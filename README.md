# paperclip-mcp

> Full control of your [Paperclip](https://paperclip.ing) AI dashboard via MCP — usable in Claude Code, Cowork, and any MCP-compatible client.

**20 tools** covering every tab of the Paperclip dashboard:

- 📊 Dashboard overview
- 🤖 Agent management (list, hire, wake, monitor)
- 📋 Issue CRUD (create, update, cancel, filter)
- 🏃 Run history + live transcript viewer
- 🎯 Goals & Projects
- 💰 Budget tracking
- ✅ Approvals queue
- 🔧 Raw API passthrough for anything else

---

## Quick Start

```bash
git clone https://github.com/creativerrr/paperclip-mcp
cd paperclip-mcp
npm install
cp .env.example .env
# edit .env with your PAPERCLIP_COMPANY_ID
node index.js  # test it works
```

---

## Configuration

Set these in your `.env` file or pass as environment variables:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PAPERCLIP_COMPANY_ID` | ✅ | — | Your company UUID (from the dashboard URL) |
| `PAPERCLIP_API_URL` | — | `http://127.0.0.1:3100` | Paperclip server URL |
| `PAPERCLIP_API_KEY` | — | — | API key (not needed on local/trusted instances) |
| `PAPERCLIP_COMPANY_SLUG` | — | — | Company slug for UI links (e.g. `BOLA`) |

**Finding your Company ID:** open your Paperclip dashboard, the UUID is in the URL or in Settings.

---

## Install in Claude Code

Add to your `~/.claude/claude_code_config.json`:

```json
{
  "mcpServers": {
    "paperclip": {
      "command": "node",
      "args": ["/Users/you/paperclip-mcp/index.js"],
      "env": {
        "PAPERCLIP_API_URL": "http://127.0.0.1:3100",
        "PAPERCLIP_COMPANY_ID": "your-company-uuid-here",
        "PAPERCLIP_COMPANY_SLUG": "BOLA"
      }
    }
  }
}
```

Or run the install script:

```bash
./install.sh
```

---

## Install in Cowork

Copy `SKILL.md` to your Cowork skills folder:

```bash
cp SKILL.md ~/.claude/skills/paperclip/SKILL.md
```

Claude will now automatically use this skill whenever you ask about Paperclip.

---

## Tools

| Tool | Description |
|------|-------------|
| `dashboard` | Full company overview |
| `list_agents` | All agents with IDs and roles |
| `get_agent` | Agent details by slug or UUID |
| `agent_status` | Real-time snapshot of one agent |
| `wake_agent` | Trigger agent to run now |
| `list_runs` | Run history (company or agent) |
| `get_run` | Full run transcript |
| `list_live_runs` | Currently executing runs |
| `list_issues` | Issues with filters |
| `get_issue` | Issue by UUID or BOLA-5 style ID |
| `create_issue` | Create and optionally assign issue |
| `update_issue` | Update any issue field |
| `cancel_issue` | Cancel an issue |
| `list_goals` | Company goals |
| `create_goal` | Add new goal |
| `list_projects` | All projects |
| `hire_agent` | Create a new agent |
| `get_budgets` | Budget/spending overview |
| `list_approvals` | Pending approvals |
| `health` | Server health check |
| `api_call` | Raw HTTP call to any endpoint |

---

## Example prompts (once installed)

```
Show me the dashboard
What issues are in progress?
Wake up Sheldon CEO
Create an issue: "Write blog post" assigned to Resi Researcher, high priority
What did Sheldon do in his last run?
List all running agents
Hire a new agent called "Video Editor" with role editor
```

---

## Requirements

- Node.js 18+
- Paperclip running locally (default: `http://127.0.0.1:3100`)

---

## License

MIT
