from __future__ import annotations
from typing import Any
from core.embeddings import compute_embedding, cosine_similarity
from core.models import CallContext, Connector, ToolResult


class InternalConnector(Connector):
    provider_key = "internal"
    required_scopes = []

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        pool = ctx.db_pool
        if tool == "tasks.create_local":
            if not pool:
                return ToolResult(ok=False, summary="Database unavailable")
            with pool.connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO user_tasks (user_id, title, description, priority, completed, created_at)
                        VALUES (%s, %s, %s, %s, FALSE, NOW())
                        RETURNING id
                        """,
                        (ctx.user_id, args["title"], args.get("description", ""), args.get("priority", "MEDIUM")),
                    )
                    row = cur.fetchone()
                    conn.commit()
            task_id = row["id"] if row else None
            return ToolResult(
                ok=True,
                data={"task_id": task_id, "title": args["title"]},
                summary=f"Created local task '{args['title']}' (ID {task_id}).",
            )

        if tool == "events.create_local":
            if not pool:
                return ToolResult(ok=False, summary="Database unavailable")
            with pool.connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO user_events (user_id, title, description, start_time, end_time, location, is_all_day, created_at)
                        VALUES (%s, %s, %s, %s::timestamp, %s::timestamp, %s, FALSE, NOW())
                        RETURNING id
                        """,
                        (ctx.user_id, args["title"], args.get("description", ""), args["start_time"], args["end_time"], args.get("location", "")),
                    )
                    row = cur.fetchone()
                    conn.commit()
            event_id = row["id"] if row else None
            return ToolResult(
                ok=True,
                data={"event_id": event_id, "title": args["title"]},
                summary=f"Created local event '{args['title']}' (ID {event_id}).",
            )

        if tool == "knowledge.ask":
            query = args["query"]
            docs = self._search_kb(pool, query)
            return ToolResult(ok=True, data={"documents": docs}, summary=f"Found {len(docs)} knowledge document(s) for '{query}'.")

        if tool == "internal.cross_search":
            query = args["query"]
            q_vec = compute_embedding(query)
            hits: list[dict[str, Any]] = []
            if pool:
                # 1. Knowledge base
                for d in self._search_kb(pool, query):
                    hits.append({"source": "knowledge_base", "title": d["title"], "snippet": d["content"][:200]})
                # 2. User app data (emails, meetings, etc.)
                with pool.connection() as conn:
                    with conn.cursor() as cur:
                        cur.execute("SELECT data_type, data_list FROM rag_app_data WHERE user_id = %s", (str(ctx.user_id),))
                        for row in cur.fetchall():
                            for item in (row.get("data_list") or []):
                                text = str(item)
                                if query.lower() in text.lower():
                                    hits.append({"source": row["data_type"], "title": item.get("subject") or item.get("title") or "Item", "snippet": text[:200]})
                        # 3. Semantic user_memory
                        cur.execute("SELECT kind, content, embedding_json FROM user_memory WHERE user_id = %s LIMIT 50", (ctx.user_id,))
                        for row in cur.fetchall():
                            emb = row.get("embedding_json")
                            if isinstance(emb, list) and cosine_similarity(q_vec, emb) > 0.25:
                                hits.append({"source": f"memory:{row['kind']}", "title": row["kind"], "snippet": row["content"][:200]})
            return ToolResult(ok=True, data={"hits": hits[:15]}, summary=f"Cross-service search found {len(hits)} item(s) for '{query}'.")

        if tool == "skills.recommend":
            return ToolResult(ok=True, data={"department": args.get("department", "General")}, summary="Skill recommendations ready.")

        if tool == "digest.today":
            if not pool:
                return ToolResult(ok=False, summary="Database unavailable")
            with pool.connection() as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT title, start_time, location FROM user_events WHERE user_id = %s AND start_time >= NOW() ORDER BY start_time ASC LIMIT 5", (ctx.user_id,))
                    events = cur.fetchall()
                    cur.execute("SELECT title, priority, due_date FROM user_tasks WHERE user_id = %s AND completed = FALSE ORDER BY created_at DESC LIMIT 5", (ctx.user_id,))
                    tasks = cur.fetchall()
                    cur.execute("SELECT data_type, data_list FROM rag_app_data WHERE user_id = %s", (str(ctx.user_id),))
                    app_rows = cur.fetchall()
            parts = []
            for row in app_rows:
                items = row.get("data_list") or []
                if items:
                    titles = [str(i.get("subject") or i.get("title") or "Item") for i in items[:3]]
                    parts.append(f"{row['data_type']}: {', '.join(titles)}")
            if events:
                parts.append(f"Upcoming events: {', '.join(e['title'] for e in events)}")
            if tasks:
                parts.append(f"Open tasks: {', '.join(t['title'] for t in tasks)}")
            summary = " | ".join(parts) if parts else "No urgent emails, meetings, or tasks found for today."
            return ToolResult(ok=True, data={"events": events, "tasks": tasks}, summary=summary)

        return ToolResult(ok=False, summary=f"Unknown internal tool: {tool}")

    def _search_kb(self, pool: Any, query: str) -> list[dict[str, Any]]:
        if not pool:
            return []
        with pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT document_id, title, content, source
                    FROM rag_knowledge_documents
                    WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))
                          @@ plainto_tsquery('english', %s)
                    LIMIT 5
                    """,
                    (query,),
                )
                return cur.fetchall()
