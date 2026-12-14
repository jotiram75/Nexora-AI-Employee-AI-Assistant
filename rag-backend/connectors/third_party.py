from __future__ import annotations
from typing import Any
import httpx
from core.models import CallContext, Connector, ToolResult


async def _rest_call(
    method: str,
    url: str,
    headers: dict[str, str],
    json_body: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.request(method, url, headers=headers, json=json_body, params=params)
        try:
            data = resp.json()
        except Exception:
            data = {"raw": resp.text}
        return resp.status_code, data


class SlackConnector(Connector):
    provider_key = "slack"
    required_scopes = ["channels:read"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        if tool == "slack.list_channels":
            status, data = await _rest_call("GET", "https://slack.com/api/conversations.list", headers, params={"limit": args.get("limit", 20)})
            if status >= 400 or not data.get("ok", True):
                return ToolResult(ok=False, summary=f"Slack error: {data.get('error', status)}", error={"code": status, "message": str(data), "retryable": status in (429, 500, 503)})
            channels = data.get("channels", [])
            return ToolResult(ok=True, data={"channels": channels}, summary=f"Listed {len(channels)} Slack channel(s).")
        if tool == "slack.search_messages":
            status, data = await _rest_call("GET", "https://slack.com/api/search.messages", headers, params={"query": args["query"]})
            if status >= 400 or not data.get("ok", True):
                return ToolResult(ok=False, summary=f"Slack error: {data.get('error', status)}")
            matches = data.get("messages", {}).get("matches", [])
            return ToolResult(ok=True, data={"matches": matches}, summary=f"Found {len(matches)} Slack message(s) for '{args['query']}'.")
        if tool in ("slack.post_message", "slack.dm"):
            channel = args.get("channel") or args.get("user")
            status, data = await _rest_call("POST", "https://slack.com/api/chat.postMessage", headers, json_body={"channel": channel, "text": args["text"]})
            if status >= 400 or not data.get("ok", True):
                return ToolResult(ok=False, summary=f"Slack error: {data.get('error', status)}")
            return ToolResult(ok=True, data=data, summary=f"Posted Slack message to {channel}.")
        return ToolResult(ok=False, summary=f"Unknown Slack tool: {tool}")


class JiraConnector(Connector):
    provider_key = "jira"
    required_scopes = ["read:jira-work"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Accept": "application/json", "Content-Type": "application/json"}
        base = "https://api.atlassian.com/ex/jira/cloud/rest/api/3"
        if tool == "jira.search_issues":
            status, data = await _rest_call("GET", f"{base}/search", headers, params={"jql": args["jql"]})
            if status >= 400:
                return ToolResult(ok=False, summary=f"Jira error ({status})", error={"code": status, "message": str(data), "retryable": status >= 500})
            issues = data.get("issues", [])
            return ToolResult(ok=True, data={"issues": issues}, summary=f"Found {len(issues)} Jira issue(s).")
        if tool == "jira.get_issue":
            status, data = await _rest_call("GET", f"{base}/issue/{args['issue_key']}", headers)
            if status >= 400:
                return ToolResult(ok=False, summary=f"Jira error ({status})")
            return ToolResult(ok=True, data=data, summary=f"Fetched Jira issue {args['issue_key']}.")
        if tool == "jira.create_issue":
            payload = {"fields": {"project": {"key": args["project"]}, "summary": args["summary"], "issuetype": {"name": args.get("issue_type", "Task")}}}
            status, data = await _rest_call("POST", f"{base}/issue", headers, json_body=payload)
            if status >= 400:
                return ToolResult(ok=False, summary=f"Jira create failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Created Jira issue {data.get('key', '')}.")
        if tool == "jira.comment":
            status, data = await _rest_call("POST", f"{base}/issue/{args['issue_key']}/comment", headers, json_body={"body": args["body"]})
            if status >= 400:
                return ToolResult(ok=False, summary=f"Jira comment failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Commented on {args['issue_key']}.")
        if tool == "jira.transition":
            status, data = await _rest_call("POST", f"{base}/issue/{args['issue_key']}/transitions", headers, json_body={"transition": {"id": args["transition_id"]}})
            if status >= 400:
                return ToolResult(ok=False, summary=f"Jira transition failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Transitioned {args['issue_key']}.")
        return ToolResult(ok=False, summary=f"Unknown Jira tool: {tool}")


class GitHubConnector(Connector):
    provider_key = "github"
    required_scopes = ["repo"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
        base = "https://api.github.com"
        repo = args.get("repo", "")
        if tool == "github.list_repos":
            status, data = await _rest_call("GET", f"{base}/user/repos", headers, params={"sort": "updated", "per_page": args.get("per_page", 20)})
            if status >= 400:
                return ToolResult(ok=False, summary=f"GitHub error ({status}): {data}", error={"code": status, "message": str(data), "retryable": status >= 500})
            repos = data if isinstance(data, list) else []
            names = [r.get("full_name", r.get("name", "")) for r in repos]
            return ToolResult(
                ok=True,
                data={"repos": repos},
                summary=f"Found {len(repos)} GitHub repositories: " + ", ".join(names[:10]),
                links=[{"label": r.get("name", "Repo"), "url": r.get("html_url", "")} for r in repos[:5] if r.get("html_url")],
            )
        if tool == "github.list_prs":
            status, data = await _rest_call("GET", f"{base}/repos/{repo}/pulls", headers)
            if status >= 400:
                return ToolResult(ok=False, summary=f"GitHub error ({status})")
            prs = data if isinstance(data, list) else []
            return ToolResult(ok=True, data={"prs": prs}, summary=f"Found {len(prs)} open PR(s) in {repo}.")
        if tool == "github.get_pr":
            status, data = await _rest_call("GET", f"{base}/repos/{repo}/pulls/{args['pr_number']}", headers)
            if status >= 400:
                return ToolResult(ok=False, summary=f"GitHub error ({status})")
            return ToolResult(ok=True, data=data, summary=f"Fetched PR #{args['pr_number']}: {data.get('title', '')}")
        if tool == "github.create_issue":
            status, data = await _rest_call("POST", f"{base}/repos/{repo}/issues", headers, json_body={"title": args["title"], "body": args.get("body", "")})
            if status >= 400:
                return ToolResult(ok=False, summary=f"GitHub create issue failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Created GitHub issue #{data.get('number', '')}.", links=[{"label": "Open Issue", "url": data.get("html_url", "")}] if data.get("html_url") else [])
        if tool == "github.comment":
            status, data = await _rest_call("POST", f"{base}/repos/{repo}/issues/{args['issue_number']}/comments", headers, json_body={"body": args["body"]})
            if status >= 400:
                return ToolResult(ok=False, summary=f"GitHub comment failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Commented on #{args['issue_number']} in {repo}.")
        return ToolResult(ok=False, summary=f"Unknown GitHub tool: {tool}")


class NotionConnector(Connector):
    provider_key = "notion"
    required_scopes = ["read_content"]

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Notion-Version": "2022-06-28", "Content-Type": "application/json"}
        base = "https://api.notion.com/v1"
        if tool == "notion.search":
            status, data = await _rest_call("POST", f"{base}/search", headers, json_body={"query": args["query"]})
            if status >= 400:
                return ToolResult(ok=False, summary=f"Notion error ({status})")
            results = data.get("results", [])
            return ToolResult(ok=True, data={"results": results}, summary=f"Found {len(results)} Notion item(s) matching '{args['query']}'.")
        if tool == "notion.read_page":
            status, data = await _rest_call("GET", f"{base}/pages/{args['page_id']}", headers)
            if status >= 400:
                return ToolResult(ok=False, summary=f"Notion error ({status})")
            return ToolResult(ok=True, data=data, summary=f"Read Notion page {args['page_id']}.")
        if tool == "notion.create_page":
            payload = {"parent": {"page_id": args["parent_id"]}, "properties": {"title": [{"text": {"content": args["title"]}}]}}
            status, data = await _rest_call("POST", f"{base}/pages", headers, json_body=payload)
            if status >= 400:
                return ToolResult(ok=False, summary=f"Notion create failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Created Notion page '{args['title']}'.")
        if tool == "notion.append_block":
            payload = {"children": [{"object": "block", "type": "paragraph", "paragraph": {"rich_text": [{"type": "text", "text": {"content": args["text"]}}]}}]}
            status, data = await _rest_call("PATCH", f"{base}/blocks/{args['page_id']}/children", headers, json_body=payload)
            if status >= 400:
                return ToolResult(ok=False, summary=f"Notion append failed ({status})")
            return ToolResult(ok=True, data=data, summary=f"Appended block to Notion page {args['page_id']}.")
        return ToolResult(ok=False, summary=f"Unknown Notion tool: {tool}")


class TrelloConnector(Connector):
    provider_key = "trello"

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}"}
        if tool == "trello.list_boards":
            status, data = await _rest_call("GET", "https://api.trello.com/1/members/me/boards", headers)
            return ToolResult(ok=status < 400, data={"boards": data}, summary=f"Listed Trello boards (status {status}).")
        if tool == "trello.create_card":
            status, data = await _rest_call("POST", "https://api.trello.com/1/cards", headers, params={"idList": args["list_id"], "name": args["name"], "desc": args.get("desc", "")})
            return ToolResult(ok=status < 400, data=data, summary=f"Created Trello card '{args['name']}'.")
        return ToolResult(ok=False, summary=f"Unknown Trello tool: {tool}")


class TeamsConnector(Connector):
    provider_key = "teams"

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        if tool == "teams.list_channels":
            status, data = await _rest_call("GET", f"https://graph.microsoft.com/v1.0/teams/{args['team_id']}/channels", headers)
            return ToolResult(ok=status < 400, data=data, summary=f"Listed Teams channels (status {status}).")
        if tool == "teams.post_message":
            status, data = await _rest_call("POST", f"https://graph.microsoft.com/v1.0/teams/{args['team_id']}/channels/{args['channel_id']}/messages", headers, json_body={"body": {"content": args["text"]}})
            return ToolResult(ok=status < 400, data=data, summary=f"Posted message to Teams channel {args['channel_id']}.")
        return ToolResult(ok=False, summary=f"Unknown Teams tool: {tool}")


class ZoomConnector(Connector):
    provider_key = "zoom"

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        token = await ctx.get_access_token(self.provider_key)
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        if tool == "zoom.list_meetings":
            status, data = await _rest_call("GET", "https://api.zoom.us/v2/users/me/meetings", headers)
            return ToolResult(ok=status < 400, data=data, summary=f"Listed Zoom meetings (status {status}).")
        if tool == "zoom.create_meeting":
            status, data = await _rest_call("POST", "https://api.zoom.us/v2/users/me/meetings", headers, json_body={"topic": args["topic"], "start_time": args.get("start_time"), "duration": args.get("duration", 30)})
            return ToolResult(ok=status < 400, data=data, summary=f"Created Zoom meeting '{args['topic']}'.")
        return ToolResult(ok=False, summary=f"Unknown Zoom tool: {tool}")
