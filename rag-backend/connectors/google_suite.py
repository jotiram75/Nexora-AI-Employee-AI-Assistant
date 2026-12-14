from __future__ import annotations
import base64
import re
from email.message import EmailMessage
from typing import Any
import httpx
from core.models import CallContext, Connector, ToolResult


async def _google_request(
    method: str,
    url: str,
    token: str,
    json_body: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.request(method, url, headers=headers, json=json_body, params=params)
        try:
            data = resp.json()
        except Exception:
            data = {"raw": resp.text}
        return resp.status_code, data


def _map_http_error(status: int, data: dict[str, Any], provider: str) -> ToolResult:
    msg = data.get("error", {}).get("message", str(data)) if isinstance(data.get("error"), dict) else str(data)
    retryable = status in (429, 500, 502, 503, 504)
    hint = f" Please disconnect and reconnect {provider} in Integrations to grant the required permissions." if status in (401, 403) else ""
    return ToolResult(
        ok=False,
        summary=f"{provider} API error ({status}): {msg}{hint}",
        error={"code": status, "message": msg, "retryable": retryable},
    )


def _normalize_recipients(val: Any) -> str:
    if not val:
        return ""
    if isinstance(val, list):
        raw_items = [str(v) for v in val]
    else:
        raw_items = [str(val)]
    emails: list[str] = []
    for item in raw_items:
        found = re.findall(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}", item)
        emails.extend(found)
    return ", ".join(dict.fromkeys(emails))


class GmailConnector(Connector):
    provider_key = "gmail"
    required_scopes = ["https://www.googleapis.com/auth/gmail.readonly"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://gmail.googleapis.com/gmail/v1/users/me"

        if tool == "gmail.search":
            raw_q = args["query"].strip()
            lower_q = raw_q.lower()
            if any(k in lower_q for k in ("important", "urgent", "imp update", "priority", "new today")):
                gmail_q = "is:unread OR is:important newer_than:2d"
            else:
                gmail_q = raw_q
            status, data = await _google_request(
                "GET", f"{base}/messages", token,
                params={"q": gmail_q, "maxResults": args.get("max_results", 5)},
            )
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            msgs = data.get("messages", [])
            details = []
            for m in msgs[:5]:
                st_m, dm = await _google_request("GET", f"{base}/messages/{m['id']}", token, params={"format": "metadata", "metadataHeaders": ["Subject", "From", "Date"]})
                if st_m < 400:
                    hdrs = {h["name"]: h["value"] for h in dm.get("payload", {}).get("headers", [])}
                    details.append(f"{hdrs.get('Subject', '(No Subject)')} from {hdrs.get('From', 'unknown')}")
            summary = f"Found {len(msgs)} Gmail message(s) matching '{raw_q}'." + (" " + "; ".join(details) if details else "")
            return ToolResult(
                ok=True,
                data={"messages": msgs, "details": details},
                summary=summary,
                links=[{"label": f"Message {m['id']}", "url": f"https://mail.google.com/mail/u/0/#inbox/{m['id']}"} for m in msgs[:3]],
            )

        if tool == "gmail.read":
            mid = args["message_id"]
            status, data = await _google_request("GET", f"{base}/messages/{mid}", token, params={"format": "full"})
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            headers = {h["name"]: h["value"] for h in data.get("payload", {}).get("headers", [])}
            snippet = data.get("snippet", "")
            return ToolResult(
                ok=True,
                data={"id": mid, "subject": headers.get("Subject", ""), "from": headers.get("From", ""), "snippet": snippet},
                summary=f"Read email '{headers.get('Subject', mid)}' from {headers.get('From', 'unknown')}: {snippet}",
                links=[{"label": "Open in Gmail", "url": f"https://mail.google.com/mail/u/0/#inbox/{mid}"}],
            )

        if tool == "gmail.summarize_thread":
            tid = args["thread_id"]
            status, data = await _google_request("GET", f"{base}/threads/{tid}", token)
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            count = len(data.get("messages", []))
            snippets = [m.get("snippet", "") for m in data.get("messages", [])]
            return ToolResult(
                ok=True,
                data={"thread_id": tid, "message_count": count, "snippets": snippets},
                summary=f"Thread {tid} has {count} message(s): " + " | ".join(snippets[:3]),
            )

        if tool in ("gmail.send", "gmail.draft", "gmail.reply"):
            to_header = _normalize_recipients(args.get("to"))
            if not to_header:
                return ToolResult(
                    ok=False,
                    summary="Invalid or missing recipient email address in 'to'.",
                    error={"code": 400, "message": "Invalid To header", "retryable": False},
                )
            msg = EmailMessage()
            msg["To"] = to_header
            msg["Subject"] = args.get("subject", "Re: Conversation")
            cc_header = _normalize_recipients(args.get("cc"))
            if cc_header:
                msg["Cc"] = cc_header
            msg.set_content(args.get("body", ""))
            raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")

            if tool == "gmail.draft":
                status, data = await _google_request("POST", f"{base}/drafts", token, json_body={"message": {"raw": raw}})
                if status >= 400:
                    return _map_http_error(status, data, "gmail")
                return ToolResult(ok=True, data=data, summary=f"Created draft to {msg['To']}.")

            body_payload: dict[str, Any] = {"raw": raw}
            if tool == "gmail.reply" and args.get("thread_id"):
                body_payload["threadId"] = args["thread_id"]
            status, data = await _google_request("POST", f"{base}/messages/send", token, json_body=body_payload)
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Sent email to {msg['To']} with subject '{msg['Subject']}'.",
                links=[{"label": "Sent in Gmail", "url": "https://mail.google.com/mail/u/0/#sent"}],
            )

        if tool == "gmail.label":
            mid = args["message_id"]
            status, data = await _google_request(
                "POST", f"{base}/messages/{mid}/modify", token,
                json_body={"addLabelIds": args.get("add_labels", []), "removeLabelIds": args.get("remove_labels", [])},
            )
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            return ToolResult(ok=True, data=data, summary=f"Updated labels on message {mid}.")

        if tool == "gmail.archive":
            mid = args["message_id"]
            status, data = await _google_request(
                "POST", f"{base}/messages/{mid}/modify", token,
                json_body={"removeLabelIds": ["INBOX"]},
            )
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Archived message {mid}.",
                undo={"tool": "gmail.label", "args": {"message_id": mid, "add_labels": ["INBOX"]}},
            )

        if tool == "gmail.trash":
            mid = args["message_id"]
            status, data = await _google_request("POST", f"{base}/messages/{mid}/trash", token)
            if status >= 400:
                return _map_http_error(status, data, "gmail")
            return ToolResult(ok=True, data=data, summary=f"Moved message {mid} to Trash.")

        return ToolResult(ok=False, summary=f"Unknown gmail tool: {tool}")


class CalendarConnector(Connector):
    provider_key = "calendar"
    required_scopes = ["https://www.googleapis.com/auth/calendar.readonly"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://www.googleapis.com/calendar/v3/calendars/primary"

        if tool == "calendar.list_events":
            params: dict[str, Any] = {"singleEvents": "true", "orderBy": "startTime", "maxResults": args.get("max_results", 10)}
            if args.get("time_min"):
                params["timeMin"] = args["time_min"]
            if args.get("time_max"):
                params["timeMax"] = args["time_max"]
            status, data = await _google_request("GET", f"{base}/events", token, params=params)
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            items = data.get("items", [])
            return ToolResult(
                ok=True,
                data={"events": items},
                summary=f"Found {len(items)} upcoming calendar event(s).",
                links=[{"label": e.get("summary", "Event"), "url": e.get("htmlLink", "")} for e in items[:3] if e.get("htmlLink")],
            )

        if tool == "calendar.find_free_slots":
            date_str = args["date"]
            status, data = await _google_request(
                "GET", f"{base}/events", token,
                params={"timeMin": f"{date_str}T00:00:00Z", "timeMax": f"{date_str}T23:59:59Z", "singleEvents": "true"},
            )
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            busy = [(e.get("start", {}), e.get("end", {})) for e in data.get("items", [])]
            return ToolResult(ok=True, data={"date": date_str, "busy_intervals": busy}, summary=f"Checked availability on {date_str}; {len(busy)} busy block(s) found.")

        if tool == "calendar.create_event":
            payload: dict[str, Any] = {
                "summary": args["title"],
                "description": args.get("description", ""),
                "start": {"dateTime": args["start"]},
                "end": {"dateTime": args["end"]},
            }
            if args.get("attendees"):
                payload["attendees"] = [{"email": e} for e in args["attendees"]]
            params = {}
            if args.get("add_meet"):
                payload["conferenceData"] = {"createRequest": {"requestId": ctx.request_id}}
                params["conferenceDataVersion"] = 1
            status, data = await _google_request("POST", f"{base}/events", token, json_body=payload, params=params)
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            eid = data.get("id", "")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Created calendar event '{args['title']}'.",
                links=[{"label": "Open Event", "url": data.get("htmlLink", "")}] if data.get("htmlLink") else [],
                undo={"tool": "calendar.delete_event", "args": {"event_id": eid}} if eid else None,
            )

        if tool == "calendar.update_event":
            eid = args["event_id"]
            payload = {}
            if "title" in args:
                payload["summary"] = args["title"]
            if "description" in args:
                payload["description"] = args["description"]
            if "start" in args:
                payload["start"] = {"dateTime": args["start"]}
            if "end" in args:
                payload["end"] = {"dateTime": args["end"]}
            status, data = await _google_request("PATCH", f"{base}/events/{eid}", token, json_body=payload)
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            return ToolResult(ok=True, data=data, summary=f"Updated event {eid}.")

        if tool == "calendar.delete_event":
            eid = args["event_id"]
            status, data = await _google_request("DELETE", f"{base}/events/{eid}", token)
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            return ToolResult(ok=True, data={"deleted": eid}, summary=f"Deleted calendar event {eid}.")

        if tool == "calendar.add_meet_link":
            eid = args["event_id"]
            payload = {"conferenceData": {"createRequest": {"requestId": ctx.request_id}}}
            status, data = await _google_request("PATCH", f"{base}/events/{eid}", token, json_body=payload, params={"conferenceDataVersion": 1})
            if status >= 400:
                return _map_http_error(status, data, "calendar")
            return ToolResult(ok=True, data=data, summary=f"Added Google Meet link to event {eid}.")

        return ToolResult(ok=False, summary=f"Unknown calendar tool: {tool}")


class DriveConnector(Connector):
    provider_key = "drive"
    required_scopes = ["https://www.googleapis.com/auth/drive.readonly"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://www.googleapis.com/drive/v3"

        if tool == "drive.search":
            q = f"name contains '{args['query']}' and trashed = false"
            status, data = await _google_request(
                "GET", f"{base}/files", token,
                params={"q": q, "pageSize": args.get("max_results", 10), "fields": "files(id,name,mimeType,webViewLink)"},
            )
            if status >= 400:
                return _map_http_error(status, data, "drive")
            files = data.get("files", [])
            return ToolResult(
                ok=True,
                data={"files": files},
                summary=f"Found {len(files)} Drive file(s) for '{args['query']}'.",
                links=[{"label": f["name"], "url": f.get("webViewLink", "")} for f in files[:3] if f.get("webViewLink")],
            )

        if tool == "drive.read_file":
            fid = args["file_id"]
            status, data = await _google_request("GET", f"{base}/files/{fid}", token, params={"fields": "id,name,mimeType,webViewLink,description"})
            if status >= 400:
                return _map_http_error(status, data, "drive")
            return ToolResult(ok=True, data=data, summary=f"Drive file '{data.get('name', fid)}' ({data.get('mimeType', '')}).")

        if tool == "drive.create_folder":
            payload: dict[str, Any] = {"name": args["name"], "mimeType": "application/vnd.google-apps.folder"}
            if args.get("parent_id"):
                payload["parents"] = [args["parent_id"]]
            status, data = await _google_request("POST", f"{base}/files", token, json_body=payload)
            if status >= 400:
                return _map_http_error(status, data, "drive")
            return ToolResult(ok=True, data=data, summary=f"Created Drive folder '{args['name']}'.")

        if tool == "drive.upload":
            import json as _json
            boundary = "novawork_boundary_12345"
            meta = _json.dumps({"name": args["name"], "mimeType": args.get("mime_type", "text/plain")})
            body_text = args.get("content", "")
            multipart_body = (
                f"--{boundary}\r\n"
                "Content-Type: application/json; charset=UTF-8\r\n\r\n"
                f"{meta}\r\n"
                f"--{boundary}\r\n"
                f"Content-Type: {args.get('mime_type', 'text/plain')}\r\n\r\n"
                f"{body_text}\r\n"
                f"--{boundary}--"
            ).encode("utf-8")
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": f"multipart/related; boundary={boundary}",
                    },
                    content=multipart_body,
                )
                data = resp.json() if resp.content else {}
                if resp.status_code >= 400:
                    return _map_http_error(resp.status_code, data, "drive")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Uploaded Drive file '{args['name']}' with content ({len(body_text)} chars).",
                links=[{"label": args["name"], "url": data.get("webViewLink", "")}] if data.get("webViewLink") else [],
            )

        if tool == "drive.share":
            fid = args["file_id"]
            payload = {"type": "user", "role": args.get("role", "reader"), "emailAddress": args["email"]}
            status, data = await _google_request("POST", f"{base}/files/{fid}/permissions", token, json_body=payload)
            if status >= 400:
                return _map_http_error(status, data, "drive")
            return ToolResult(ok=True, data=data, summary=f"Shared Drive file {fid} with {args['email']}.")

        if tool == "drive.move":
            fid = args["file_id"]
            status, data = await _google_request("PATCH", f"{base}/files/{fid}", token, params={"addParents": args["folder_id"]})
            if status >= 400:
                return _map_http_error(status, data, "drive")
            return ToolResult(ok=True, data=data, summary=f"Moved file {fid} to folder {args['folder_id']}.")

        if tool == "drive.delete":
            fid = args["file_id"]
            status, data = await _google_request("DELETE", f"{base}/files/{fid}", token)
            if status >= 400:
                return _map_http_error(status, data, "drive")
            return ToolResult(ok=True, data={"deleted": fid}, summary=f"Deleted Drive file {fid}.")

        return ToolResult(ok=False, summary=f"Unknown drive tool: {tool}")


class DocsConnector(Connector):
    provider_key = "docs"
    required_scopes = ["https://www.googleapis.com/auth/documents"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://docs.googleapis.com/v1/documents"

        if tool == "docs.create":
            status, data = await _google_request("POST", base, token, json_body={"title": args["title"]})
            if status >= 400:
                return _map_http_error(status, data, "docs")
            doc_id = data.get("documentId", "")
            if args.get("content") and doc_id:
                await _google_request(
                    "POST", f"{base}/{doc_id}:batchUpdate", token,
                    json_body={"requests": [{"insertText": {"location": {"index": 1}, "text": args["content"]}}]},
                )
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Created Google Doc '{args['title']}'.",
                links=[{"label": args["title"], "url": f"https://docs.google.com/document/d/{doc_id}/edit"}] if doc_id else [],
            )

        if tool == "docs.read":
            doc_id = args["document_id"]
            status, data = await _google_request("GET", f"{base}/{doc_id}", token)
            if status >= 400:
                return _map_http_error(status, data, "docs")
            return ToolResult(ok=True, data={"documentId": doc_id, "title": data.get("title", "")}, summary=f"Read Google Doc '{data.get('title', doc_id)}'.")

        if tool == "docs.append":
            doc_id = args["document_id"]
            status, data = await _google_request(
                "POST", f"{base}/{doc_id}:batchUpdate", token,
                json_body={"requests": [{"insertText": {"endOfSegmentLocation": {}, "text": args["text"]}}]},
            )
            if status >= 400:
                return _map_http_error(status, data, "docs")
            return ToolResult(ok=True, data=data, summary=f"Appended text to Doc {doc_id}.")

        if tool == "docs.replace_text":
            doc_id = args["document_id"]
            status, data = await _google_request(
                "POST", f"{base}/{doc_id}:batchUpdate", token,
                json_body={"requests": [{"replaceAllText": {"containsText": {"text": args["find"]}, "replaceText": args["replace"]}}]},
            )
            if status >= 400:
                return _map_http_error(status, data, "docs")
            return ToolResult(ok=True, data=data, summary=f"Replaced text in Doc {doc_id}.")

        return ToolResult(ok=False, summary=f"Unknown docs tool: {tool}")


class SheetsConnector(Connector):
    provider_key = "sheets"
    required_scopes = ["https://www.googleapis.com/auth/spreadsheets"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://sheets.googleapis.com/v4/spreadsheets"

        if tool == "sheets.create":
            status, data = await _google_request("POST", base, token, json_body={"properties": {"title": args["title"]}})
            if status >= 400:
                return _map_http_error(status, data, "sheets")
            sid = data.get("spreadsheetId", "")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Created Google Sheet '{args['title']}'.",
                links=[{"label": args["title"], "url": f"https://docs.google.com/spreadsheets/d/{sid}/edit"}] if sid else [],
            )

        if tool == "sheets.read_range":
            sid, rng = args["spreadsheet_id"], args["range"]
            status, data = await _google_request("GET", f"{base}/{sid}/values/{rng}", token)
            if status >= 400:
                return _map_http_error(status, data, "sheets")
            return ToolResult(ok=True, data=data, summary=f"Read {len(data.get('values', []))} row(s) from {rng}.")

        if tool == "sheets.append_rows":
            sid, rng = args["spreadsheet_id"], args["range"]
            status, data = await _google_request(
                "POST", f"{base}/{sid}/values/{rng}:append", token,
                json_body={"values": args["values"]}, params={"valueInputOption": "USER_ENTERED"},
            )
            if status >= 400:
                return _map_http_error(status, data, "sheets")
            return ToolResult(ok=True, data=data, summary=f"Appended rows to {rng}.")

        if tool == "sheets.update_range":
            sid, rng = args["spreadsheet_id"], args["range"]
            status, data = await _google_request(
                "PUT", f"{base}/{sid}/values/{rng}", token,
                json_body={"values": args["values"]}, params={"valueInputOption": "USER_ENTERED"},
            )
            if status >= 400:
                return _map_http_error(status, data, "sheets")
            return ToolResult(ok=True, data=data, summary=f"Updated range {rng}.")

        return ToolResult(ok=False, summary=f"Unknown sheets tool: {tool}")


class TasksConnector(Connector):
    provider_key = "tasks"
    required_scopes = ["https://www.googleapis.com/auth/tasks"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        base = "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks"

        if tool == "tasks.list":
            status, data = await _google_request("GET", base, token)
            if status >= 400:
                return _map_http_error(status, data, "tasks")
            items = data.get("items", [])
            return ToolResult(ok=True, data={"tasks": items}, summary=f"Found {len(items)} Google Task(s).")

        if tool == "tasks.create":
            payload = {"title": args["title"], "notes": args.get("notes", "")}
            if args.get("due"):
                payload["due"] = args["due"]
            status, data = await _google_request("POST", base, token, json_body=payload)
            if status >= 400:
                return _map_http_error(status, data, "tasks")
            tid = data.get("id", "")
            return ToolResult(
                ok=True,
                data=data,
                summary=f"Created Google Task '{args['title']}'.",
                undo={"tool": "tasks.delete", "args": {"task_id": tid}} if tid else None,
            )

        if tool == "tasks.complete":
            tid = args["task_id"]
            status, data = await _google_request("PATCH", f"{base}/{tid}", token, json_body={"status": "completed"})
            if status >= 400:
                return _map_http_error(status, data, "tasks")
            return ToolResult(ok=True, data=data, summary=f"Marked task {tid} completed.")

        if tool == "tasks.delete":
            tid = args["task_id"]
            status, data = await _google_request("DELETE", f"{base}/{tid}", token)
            if status >= 400:
                return _map_http_error(status, data, "tasks")
            return ToolResult(ok=True, data={"deleted": tid}, summary=f"Deleted task {tid}.")

        return ToolResult(ok=False, summary=f"Unknown tasks tool: {tool}")


class ContactsConnector(Connector):
    provider_key = "contacts"
    required_scopes = ["https://www.googleapis.com/auth/contacts.readonly"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        status, data = await _google_request(
            "GET",
            "https://people.googleapis.com/v1/people:searchContacts",
            token,
            params={"query": args["query"], "readMask": "names,emailAddresses"},
        )
        if status >= 400:
            return _map_http_error(status, data, "contacts")
        results = data.get("results", [])
        return ToolResult(ok=True, data={"contacts": results}, summary=f"Found {len(results)} contact(s) matching '{args['query']}'.")
