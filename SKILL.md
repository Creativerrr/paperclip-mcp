# Paperclip Dashboard Control Skill

You have full control of a Paperclip AI dashboard. Use the tools and API patterns below to manage agents, issues, runs, goals, and everything else.

---

## Configuration

The Paperclip API runs at `http://127.0.0.1:3100` by default. All API calls need the company ID in the path.

**Known values for this instance:**
- API base: `http://127.0.0.1:3100`
- Company ID: read from `PAPERCLIP_COMPANY_ID` env var (or ask the user)
- API key: read from `PAPERCLIP_API_KEY` env var (may not be required on local/trusted instances)

**Shorthand:** When writing API paths, `[cid]` = the company UUID.

---

## How to Call the API

If the MCP server (`paperclip-mcp`) is connected, use its tools directly. They are fast, formatted, and handle all edge cases.

If calling the API manually (e.g. via `bash curl` or from a Chrome tab), use:

```bash
curl -s http://127.0.0.1:3100/api/companies/[cid]/issues | jq .
```

Or from a browser tab already on the Paperclip domain, use `fetch()` in the console.

---

## MCP Tools Reference

When the `paperclip-mcp` server is connected, you have these tools:

| Tool | What it does |
|------|-------------|
| `dashboard` | Full company overview: agents, live runs, issues summary, goals, budget |
| `list_agents` | All agents with IDs, roles, adapter type |
| `get_agent` | Details of one agent by slug or UUID |
| `agent_status` | Real-time snapshot: current run, assigned issues, last activity |
| `wake_agent` | Trigger an agent to run now (tries all known wake strategies) |
| `list_runs` | Run history for company or specific agent |
| `get_run` | Full transcript of a specific run |
| `list_live_runs` | What's executing right now across all agents |
| `list_issues` | Issues with filters (status, priority, assignee, search) |
| `get_issue` | Full details by UUID or identifier (e.g. BOLA-5) |
| `create_issue` | Create new issue and optionally assign to an agent |
| `update_issue` | Change status, priority, title, assignee |
| `cancel_issue` | Cancel an issue |
| `list_goals` | Company goals |
| `create_goal` | Add a new goal |
| `list_projects` | All projects |
| `hire_agent` | Create a new agent |
| `get_budgets` | Spending / budget overview |
| `list_approvals` | Pending approvals and join requests |
| `health` | Server health and version |
| `api_call` | Raw HTTP call to any endpoint — power tool for anything not listed above |

---

## Key API Endpoints (manual / curl reference)

### Company & Health
```
GET  /api/health
GET  /api/companies
GET  /api/companies/[cid]/dashboard
GET  /api/companies/[cid]/sidebar-badges
```

### Agents
```
GET  /api/companies/[cid]/agents
GET  /api/agents/[slug]?companyId=[cid]       ← use slug (e.g. sheldon-ceo), not UUID
POST /api/companies/[cid]/agent-hires         ← hire new agent
```

### Issues (full CRUD)
```
GET    /api/companies/[cid]/issues
GET    /api/companies/[cid]/issues?status=todo&priority=high&limit=20
GET    /api/issues/[issue-uuid]
POST   /api/companies/[cid]/issues            ← create
PATCH  /api/issues/[issue-uuid]               ← update any field
```
Issue fields: `title`, `description`, `status` (todo/in_progress/done/cancelled), `priority` (critical/high/medium/low), `assigneeAgentId`, `goalId`, `projectId`, `parentId`

### Runs
```
GET  /api/companies/[cid]/heartbeat-runs
GET  /api/companies/[cid]/heartbeat-runs?agentId=[uuid]&limit=10
GET  /api/companies/[cid]/live-runs
GET  /api/heartbeat-runs/[run-uuid]
GET  /api/heartbeat-runs/[run-uuid]/workspace-operations
```

### Goals & Projects
```
GET  /api/companies/[cid]/goals
POST /api/companies/[cid]/goals
GET  /api/companies/[cid]/projects
```

### Budget & Approvals
```
GET  /api/companies/[cid]/budgets/overview
GET  /api/companies/[cid]/approvals
GET  /api/companies/[cid]/join-requests?status=pending_approval
```

---

## Common Workflows

### Check what's happening right now
1. Call `dashboard` or `list_live_runs`
2. Check `list_issues` with `status=in_progress`

### Assign and trigger an agent
1. Call `create_issue` with the task title, description, and `assigneeAgentId`
2. Paperclip automatically wakes the agent when an issue is assigned
3. Confirm with `agent_status` or `list_live_runs`

### Review a failed/succeeded run
1. Call `list_runs` with the agent's UUID
2. Pick the run UUID from the list
3. Call `get_run` to see the full transcript and tool calls

### Wake an agent that's stuck
1. Call `wake_agent` with the agent UUID — it tries all known endpoints
2. If all return 404, create a new issue assigned to the agent (that's Paperclip's primary wake mechanism)

### Hire a new agent
```
hire_agent(
  name="Video Editor",
  role="editor",
  adapterType="ollama_local",
  icon="film"
)
```

### Create a delegated sub-task
```
create_issue(
  title="Generate landing page copy",
  description="Write 3 paragraphs for the homepage...",
  assigneeAgentId="[researcher-uuid]",
  priority="high",
  goalId="[goal-uuid]"
)
```

---

## Agent Slugs (this instance)
- `sheldon-ceo` → Sheldon CEO (ceo)
- `resi-researcher` → Resi Researcher (researcher)
- `resi-researcher-2` → Resi Researcher 2
- `resi-researcher-3` → Resi Researcher 3

---

## Important Notes

- **Wake endpoint**: Paperclip's primary wake mechanism is issue assignment. The `/wake` and `/heartbeat` endpoints may return 404 depending on the version — in that case, create or update an issue assigned to the agent.
- **Agent slugs vs UUIDs**: The `/api/agents/[ref]` endpoint accepts slugs, not UUIDs. Use slugs for `get_agent`.
- **Issue identifiers**: Issues have both a UUID (`id`) and a short identifier (`BOLA-5`). The `get_issue` and `update_issue` tools accept both.
- **Pagination**: Most list endpoints accept `?limit=N`. Default is usually 20–50.
- **Auth**: Local/trusted instances (`deploymentMode: local_trusted`) don't require `PAPERCLIP_API_KEY`.

---

## Installation

See the project README for setup. The MCP server config for Claude Code:

```json
{
  "mcpServers": {
    "paperclip": {
      "command": "node",
      "args": ["/path/to/paperclip-mcp/index.js"],
      "env": {
        "PAPERCLIP_API_URL": "http://127.0.0.1:3100",
        "PAPERCLIP_COMPANY_ID": "your-company-uuid",
        "PAPERCLIP_COMPANY_SLUG": "BOLA"
      }
    }
  }
}
```
