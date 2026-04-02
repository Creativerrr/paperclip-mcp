#!/usr/bin/env node
/**
 * paperclip-mcp — Full control of a Paperclip AI dashboard via MCP
 *
 * Config (env vars or .env file):
 *   PAPERCLIP_API_URL     default: http://127.0.0.1:3100
 *   PAPERCLIP_COMPANY_ID  required
 *   PAPERCLIP_API_KEY     optional (set if your instance requires auth)
 *   PAPERCLIP_COMPANY_SLUG  optional (e.g. "BOLA") — used for UI links
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

// ─── Load .env if present ────────────────────────────────────────────────────
const envPath = join(process.cwd(), ".env");
if (existsSync(envPath)) {
  readFileSync(envPath, "utf-8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .forEach((l) => {
      const [k, ...v] = l.split("=");
      if (k && !process.env[k.trim()]) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
    });
}

// ─── Config ──────────────────────────────────────────────────────────────────
const BASE_URL = (process.env.PAPERCLIP_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const COMPANY_ID = process.env.PAPERCLIP_COMPANY_ID || "";
const API_KEY = process.env.PAPERCLIP_API_KEY || "";
const SLUG = process.env.PAPERCLIP_COMPANY_SLUG || "";

if (!COMPANY_ID) {
  console.error("[paperclip-mcp] PAPERCLIP_COMPANY_ID is required. Set it in .env or environment.");
  process.exit(1);
}

// ─── HTTP client ─────────────────────────────────────────────────────────────
async function api(method, path, body) {
  const url = `${BASE_URL}${path}`;
  const headers = { "Content-Type": "application/json" };
  if (API_KEY) headers["Authorization"] = `Bearer ${API_KEY}`;

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }

  return { status: res.status, ok: res.ok, data };
}

const get  = (path)        => api("GET",    path);
const post = (path, body)  => api("POST",   path, body);
const patch = (path, body) => api("PATCH",  path, body);
const del  = (path)        => api("DELETE", path);
const put  = (path, body)  => api("PUT",    path, body);

// ─── Helpers ─────────────────────────────────────────────────────────────────
const cPath = (p) => `/api/companies/${COMPANY_ID}${p}`;

function fmt(r) {
  if (!r.ok) return `Error ${r.status}: ${typeof r.data === "string" ? r.data : JSON.stringify(r.data)}`;
  return typeof r.data === "string" ? r.data : JSON.stringify(r.data, null, 2);
}

function fmtIssue(i) {
  return `[${i.identifier}] ${i.title}
  Status: ${i.status} | Priority: ${i.priority}
  Assignee: ${i.assigneeAgentId || i.assigneeUserId || "unassigned"}
  Created: ${i.createdAt?.slice(0,10)} | Updated: ${i.updatedAt?.slice(0,10)}
  ID: ${i.id}`;
}

function fmtAgent(a) {
  return `${a.name} (${a.role || a.nameKey || "agent"})
  ID: ${a.id} | Slug: ${a.slug}
  Adapter: ${a.adapterType || "?"}
  Status: ${a.status || "active"}`;
}

function fmtRun(r) {
  const dur = r.endedAt && r.startedAt
    ? `${Math.round((new Date(r.endedAt) - new Date(r.startedAt)) / 1000)}s`
    : "running";
  return `Run ${r.id?.slice(0, 8)}...
  Agent: ${r.agentId} | Status: ${r.status}
  Duration: ${dur}
  Started: ${r.startedAt?.slice(0, 19) || "?"}
  Issue: ${r.taskId || "none"}`;
}

// ─── MCP Server ───────────────────────────────────────────────────────────────
const server = new McpServer({
  name: "paperclip-mcp",
  version: "1.0.0",
});

// ── 1. Dashboard ──────────────────────────────────────────────────────────────
server.tool(
  "dashboard",
  "Get a full overview of the Paperclip dashboard: agents, live runs, pending tasks, budget, issues summary.",
  {},
  async () => {
    const [dash, agents, live, issues, goals, budgets, badges] = await Promise.all([
      get(cPath("/dashboard")),
      get(cPath("/agents")),
      get(cPath("/live-runs")),
      get(cPath("/issues?limit=10")),
      get(cPath("/goals")),
      get(cPath("/budgets/overview")),
      get(cPath("/sidebar-badges")),
    ]);

    const agentList = Array.isArray(agents.data) ? agents.data : [];
    const issueList = Array.isArray(issues.data) ? issues.data : [];
    const liveList  = Array.isArray(live.data)   ? live.data   : [];
    const goalList  = Array.isArray(goals.data)  ? goals.data  : [];

    const byStatus = issueList.reduce((acc, i) => {
      acc[i.status] = (acc[i.status] || 0) + 1;
      return acc;
    }, {});

    const lines = [
      `╔══ PAPERCLIP DASHBOARD ══ ${new Date().toISOString().slice(0,19)} ══╗`,
      ``,
      `AGENTS (${agentList.length})`,
      ...agentList.map(a => `  • ${a.name} [${a.role || a.nameKey}]  id:${a.id}`),
      ``,
      `LIVE RUNS (${liveList.length})`,
      liveList.length === 0 ? "  (none running)" : liveList.map(r => `  • ${r.agentId?.slice(0,8)} — ${r.taskId || "no task"}`).join("\n"),
      ``,
      `ISSUES BY STATUS`,
      ...Object.entries(byStatus).map(([s, n]) => `  ${s}: ${n}`),
      ``,
      `GOALS`,
      ...goalList.map(g => `  • [${g.status}] ${g.title}  id:${g.id}`),
      ``,
      `BUDGET`,
      budgets.ok ? `  Month spend: ${JSON.stringify(budgets.data?.monthSpend || budgets.data)}` : "  (unavailable)",
      ``,
      `DASHBOARD URL: ${BASE_URL}/${SLUG || COMPANY_ID}/dashboard`,
    ];

    return { content: [{ type: "text", text: lines.join("\n") }] };
  }
);

// ── 2. List Agents ─────────────────────────────────────────────────────────────
server.tool(
  "list_agents",
  "List all agents in the company with their IDs, roles, and current status.",
  {},
  async () => {
    const r = await get(cPath("/agents"));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };
    const agents = Array.isArray(r.data) ? r.data : [];
    const text = agents.map(fmtAgent).join("\n\n") || "No agents found.";
    return { content: [{ type: "text", text }] };
  }
);

// ── 3. Get Agent ───────────────────────────────────────────────────────────────
server.tool(
  "get_agent",
  "Get full details of a specific agent by their slug (e.g. 'sheldon-ceo') or UUID.",
  { agentRef: z.string().describe("Agent slug (e.g. 'sheldon-ceo') or UUID") },
  async ({ agentRef }) => {
    const isUuid = /^[0-9a-f-]{36}$/.test(agentRef);
    const path = isUuid
      ? `/api/agents?companyId=${COMPANY_ID}` // fallback: list and find
      : `/api/agents/${agentRef}?companyId=${COMPANY_ID}`;
    const r = await get(path);
    return { content: [{ type: "text", text: fmt(r) }] };
  }
);

// ── 4. List Runs ───────────────────────────────────────────────────────────────
server.tool(
  "list_runs",
  "List heartbeat runs for the company or a specific agent. Shows run history with status and duration.",
  {
    agentId: z.string().optional().describe("Filter by agent UUID (optional)"),
    limit:   z.number().optional().default(20).describe("Max runs to return (default 20)"),
  },
  async ({ agentId, limit = 20 }) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (agentId) qs.set("agentId", agentId);
    const r = await get(cPath(`/heartbeat-runs?${qs}`));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };
    const runs = Array.isArray(r.data) ? r.data : (r.data?.runs || []);
    const text = runs.map(fmtRun).join("\n\n") || "No runs found.";
    return { content: [{ type: "text", text }] };
  }
);

// ── 5. Get Run (transcript) ────────────────────────────────────────────────────
server.tool(
  "get_run",
  "Get the full transcript and details of a specific run by its UUID.",
  { runId: z.string().describe("Run UUID") },
  async ({ runId }) => {
    const [run, ops] = await Promise.all([
      get(`/api/heartbeat-runs/${runId}`),
      get(`/api/heartbeat-runs/${runId}/workspace-operations`),
    ]);
    const lines = ["=== RUN DETAILS ===", fmt(run), "", "=== WORKSPACE OPERATIONS ===", fmt(ops)];
    return { content: [{ type: "text", text: lines.join("\n") }] };
  }
);

// ── 6. Wake / Trigger Agent ────────────────────────────────────────────────────
server.tool(
  "wake_agent",
  "Trigger an agent to run now. Tries multiple wake strategies: direct API endpoints first, then issue assignment fallback.",
  {
    agentId:    z.string().describe("Agent UUID to wake"),
    wakeReason: z.string().optional().default("manual").describe("Wake reason label"),
    issueId:    z.string().optional().describe("Issue UUID to assign/work on (optional)"),
  },
  async ({ agentId, wakeReason = "manual", issueId }) => {
    const attempts = [
      () => post(cPath(`/agents/${agentId}/wake`), { wakeReason, issueId }),
      () => post(`/api/agents/${agentId}/wake`, { wakeReason, companyId: COMPANY_ID }),
      () => post(cPath(`/agents/${agentId}/heartbeat`), { wakeReason }),
      () => post(cPath(`/agents/${agentId}/invoke`), { wakeReason, issueId }),
      () => post(`/api/agents/${agentId}/invoke`, { companyId: COMPANY_ID }),
      () => post(cPath(`/heartbeat-runs`), { agentId, wakeReason }),
      () => post(`/api/runs`, { agentId, companyId: COMPANY_ID, wakeReason }),
    ];

    const results = [];
    for (const attempt of attempts) {
      const r = await attempt();
      results.push({ status: r.status, data: r.data });
      if (r.ok) {
        return {
          content: [{
            type: "text",
            text: `✅ Agent woken successfully!\n\n${fmt(r)}\n\nAttempts tried: ${results.length}`,
          }],
        };
      }
      if (r.status !== 404) break; // non-404 error = real error, stop trying
    }

    return {
      content: [{
        type: "text",
        text: `⚠️ All direct wake endpoints returned 404. Paperclip may wake agents only via issue assignment.\n\nResults:\n${JSON.stringify(results, null, 2)}\n\nTip: Use create_issue with assigneeAgentId to trigger the agent.`,
      }],
    };
  }
);

// ── 7. Live Runs ───────────────────────────────────────────────────────────────
server.tool(
  "list_live_runs",
  "Show all currently executing runs across all agents in real time.",
  {},
  async () => {
    const r = await get(cPath("/live-runs"));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };
    const runs = Array.isArray(r.data) ? r.data : [];
    if (runs.length === 0) return { content: [{ type: "text", text: "No runs currently executing." }] };
    const text = runs.map(r => `🟢 ${r.agentId || "?"} — ${r.id}\n   Issue: ${r.taskId || "none"}\n   Started: ${r.startedAt?.slice(0,19)}`).join("\n\n");
    return { content: [{ type: "text", text }] };
  }
);

// ── 8. List Issues ─────────────────────────────────────────────────────────────
server.tool(
  "list_issues",
  "List issues in the company. Filter by status, priority, assignee agent, or search by title.",
  {
    status:          z.enum(["todo","in_progress","done","cancelled","all"]).optional().default("all"),
    priority:        z.enum(["critical","high","medium","low","all"]).optional().default("all"),
    assigneeAgentId: z.string().optional().describe("Filter by agent UUID"),
    limit:           z.number().optional().default(25),
    search:          z.string().optional().describe("Search in title"),
  },
  async ({ status = "all", priority = "all", assigneeAgentId, limit = 25, search }) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (status   !== "all") qs.set("status",   status);
    if (priority !== "all") qs.set("priority", priority);
    if (assigneeAgentId) qs.set("assigneeAgentId", assigneeAgentId);
    if (search) qs.set("search", search);

    const r = await get(cPath(`/issues?${qs}`));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };

    let issues = Array.isArray(r.data) ? r.data : [];

    // client-side filters if server doesn't support them
    if (status !== "all")   issues = issues.filter(i => i.status === status);
    if (priority !== "all") issues = issues.filter(i => i.priority === priority);
    if (assigneeAgentId)    issues = issues.filter(i => i.assigneeAgentId === assigneeAgentId);
    if (search)             issues = issues.filter(i => i.title?.toLowerCase().includes(search.toLowerCase()));

    if (issues.length === 0) return { content: [{ type: "text", text: "No issues match the filter." }] };
    const text = issues.map(fmtIssue).join("\n\n");
    return { content: [{ type: "text", text: `Found ${issues.length} issue(s):\n\n${text}` }] };
  }
);

// ── 9. Get Issue ───────────────────────────────────────────────────────────────
server.tool(
  "get_issue",
  "Get full details of a specific issue by UUID or identifier (e.g. 'BOLA-5').",
  { issueRef: z.string().describe("Issue UUID or identifier like BOLA-5") },
  async ({ issueRef }) => {
    // If it looks like an identifier (e.g. BOLA-5), search the list
    if (/^[A-Z]+-\d+$/.test(issueRef)) {
      const r = await get(cPath("/issues?limit=100"));
      if (r.ok && Array.isArray(r.data)) {
        const issue = r.data.find(i => i.identifier === issueRef);
        if (issue) return { content: [{ type: "text", text: JSON.stringify(issue, null, 2) }] };
        return { content: [{ type: "text", text: `Issue ${issueRef} not found.` }] };
      }
    }
    const r = await get(`/api/issues/${issueRef}`);
    return { content: [{ type: "text", text: fmt(r) }] };
  }
);

// ── 10. Create Issue ───────────────────────────────────────────────────────────
server.tool(
  "create_issue",
  "Create a new issue and optionally assign it to an agent.",
  {
    title:           z.string().describe("Issue title"),
    description:     z.string().optional().describe("Detailed description / task instructions"),
    assigneeAgentId: z.string().optional().describe("Agent UUID to assign to"),
    priority:        z.enum(["critical","high","medium","low"]).optional().default("medium"),
    status:          z.enum(["todo","in_progress"]).optional().default("todo"),
    goalId:          z.string().optional().describe("Goal UUID to link to"),
    projectId:       z.string().optional().describe("Project UUID to link to"),
    parentId:        z.string().optional().describe("Parent issue UUID (for sub-issues)"),
  },
  async ({ title, description, assigneeAgentId, priority = "medium", status = "todo", goalId, projectId, parentId }) => {
    const body = { title, priority, status };
    if (description)     body.description     = description;
    if (assigneeAgentId) body.assigneeAgentId = assigneeAgentId;
    if (goalId)          body.goalId          = goalId;
    if (projectId)       body.projectId       = projectId;
    if (parentId)        body.parentId        = parentId;

    const r = await post(cPath("/issues"), body);
    if (r.ok) {
      return {
        content: [{
          type: "text",
          text: `✅ Issue created!\n\n${fmtIssue(r.data)}\n\nFull response:\n${JSON.stringify(r.data, null, 2)}`,
        }],
      };
    }
    return { content: [{ type: "text", text: fmt(r) }] };
  }
);

// ── 11. Update Issue ───────────────────────────────────────────────────────────
server.tool(
  "update_issue",
  "Update an issue: change status, priority, title, description, assignee, etc.",
  {
    issueId:         z.string().describe("Issue UUID or identifier like BOLA-5"),
    status:          z.enum(["todo","in_progress","done","cancelled"]).optional(),
    priority:        z.enum(["critical","high","medium","low"]).optional(),
    title:           z.string().optional(),
    description:     z.string().optional(),
    assigneeAgentId: z.string().optional().describe("Reassign to agent UUID, or 'unassign' to clear"),
  },
  async ({ issueId, ...fields }) => {
    // Resolve identifier → UUID if needed
    let uuid = issueId;
    if (/^[A-Z]+-\d+$/.test(issueId)) {
      const r = await get(cPath("/issues?limit=100"));
      if (r.ok && Array.isArray(r.data)) {
        const issue = r.data.find(i => i.identifier === issueId);
        if (!issue) return { content: [{ type: "text", text: `Issue ${issueId} not found.` }] };
        uuid = issue.id;
      }
    }

    const body = {};
    if (fields.status)    body.status    = fields.status;
    if (fields.priority)  body.priority  = fields.priority;
    if (fields.title)     body.title     = fields.title;
    if (fields.description !== undefined) body.description = fields.description;
    if (fields.assigneeAgentId === "unassign") body.assigneeAgentId = null;
    else if (fields.assigneeAgentId) body.assigneeAgentId = fields.assigneeAgentId;

    const r = await patch(`/api/issues/${uuid}`, body);
    return { content: [{ type: "text", text: r.ok ? `✅ Issue updated.\n\n${fmt(r)}` : fmt(r) }] };
  }
);

// ── 12. Delete / Cancel Issue ──────────────────────────────────────────────────
server.tool(
  "cancel_issue",
  "Cancel an issue (sets status to cancelled). Use delete_issue to fully remove it.",
  { issueId: z.string().describe("Issue UUID or identifier like BOLA-5") },
  async ({ issueId }) => {
    let uuid = issueId;
    if (/^[A-Z]+-\d+$/.test(issueId)) {
      const r = await get(cPath("/issues?limit=100"));
      if (r.ok && Array.isArray(r.data)) {
        const issue = r.data.find(i => i.identifier === issueId);
        if (!issue) return { content: [{ type: "text", text: `Issue ${issueId} not found.` }] };
        uuid = issue.id;
      }
    }
    const r = await patch(`/api/issues/${uuid}`, { status: "cancelled" });
    return { content: [{ type: "text", text: r.ok ? `✅ Issue cancelled.\n\n${fmt(r)}` : fmt(r) }] };
  }
);

// ── 13. Goals ─────────────────────────────────────────────────────────────────
server.tool(
  "list_goals",
  "List all company goals.",
  {},
  async () => {
    const r = await get(cPath("/goals"));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };
    const goals = Array.isArray(r.data) ? r.data : [];
    const text = goals.map(g => `[${g.status}] ${g.title}\n  ID: ${g.id}\n  Level: ${g.level}`).join("\n\n");
    return { content: [{ type: "text", text: text || "No goals found." }] };
  }
);

server.tool(
  "create_goal",
  "Create a new company goal.",
  {
    title:  z.string().describe("Goal title"),
    status: z.enum(["active","archived"]).optional().default("active"),
    level:  z.enum(["company","team","personal"]).optional().default("company"),
  },
  async ({ title, status = "active", level = "company" }) => {
    const r = await post(cPath("/goals"), { title, status, level });
    return { content: [{ type: "text", text: r.ok ? `✅ Goal created!\n\n${fmt(r)}` : fmt(r) }] };
  }
);

// ── 14. Projects ───────────────────────────────────────────────────────────────
server.tool(
  "list_projects",
  "List all projects in the company.",
  {},
  async () => {
    const r = await get(cPath("/projects"));
    if (!r.ok) return { content: [{ type: "text", text: fmt(r) }] };
    const projs = Array.isArray(r.data) ? r.data : [];
    const text = projs.map(p => `${p.name}\n  ID: ${p.id}\n  Status: ${p.status || "active"}`).join("\n\n");
    return { content: [{ type: "text", text: text || "No projects found." }] };
  }
);

// ── 15. Hire Agent ─────────────────────────────────────────────────────────────
server.tool(
  "hire_agent",
  "Create / hire a new agent in the company.",
  {
    name:        z.string().describe("Agent display name"),
    role:        z.string().describe("Agent role (e.g. 'researcher', 'ceo', 'developer')"),
    adapterType: z.string().optional().default("ollama_local").describe("LLM adapter: ollama_local, claude, openai, etc."),
    icon:        z.string().optional().describe("Icon name (e.g. 'microscope', 'star', 'code')"),
  },
  async ({ name, role, adapterType = "ollama_local", icon }) => {
    const body = { name, role, adapterType };
    if (icon) body.icon = icon;
    const r = await post(cPath("/agent-hires"), body);
    return { content: [{ type: "text", text: r.ok ? `✅ Agent hired!\n\n${fmt(r)}` : fmt(r) }] };
  }
);

// ── 16. Budgets ────────────────────────────────────────────────────────────────
server.tool(
  "get_budgets",
  "Get budget and spending overview for the company.",
  {},
  async () => {
    const r = await get(cPath("/budgets/overview"));
    return { content: [{ type: "text", text: fmt(r) }] };
  }
);

// ── 17. Approvals ─────────────────────────────────────────────────────────────
server.tool(
  "list_approvals",
  "List pending approvals / join requests that need review.",
  {},
  async () => {
    const [approvals, joins] = await Promise.all([
      get(cPath("/approvals")),
      get(cPath("/join-requests?status=pending_approval")),
    ]);
    const lines = [
      "=== APPROVALS ===", fmt(approvals),
      "", "=== JOIN REQUESTS ===", fmt(joins),
    ];
    return { content: [{ type: "text", text: lines.join("\n") }] };
  }
);

// ── 18. Health ────────────────────────────────────────────────────────────────
server.tool(
  "health",
  "Check Paperclip server health, version, and bootstrap status.",
  {},
  async () => {
    const r = await get("/api/health");
    return { content: [{ type: "text", text: fmt(r) }] };
  }
);

// ── 19. Raw API call ──────────────────────────────────────────────────────────
server.tool(
  "api_call",
  "Make a raw HTTP call to any Paperclip API endpoint. Use this for any operation not covered by dedicated tools. Path should start with /api/.",
  {
    method: z.enum(["GET","POST","PATCH","PUT","DELETE"]).default("GET"),
    path:   z.string().describe("API path, e.g. /api/companies/{id}/issues or use {cid} as placeholder for company ID"),
    body:   z.record(z.any()).optional().describe("Request body for POST/PATCH/PUT"),
  },
  async ({ method, path, body }) => {
    const resolvedPath = path.replace("{cid}", COMPANY_ID).replace("{companyId}", COMPANY_ID);
    const r = await api(method, resolvedPath, body);
    return { content: [{ type: "text", text: `HTTP ${r.status}\n\n${fmt(r)}` }] };
  }
);

// ── 20. Watch Agent (poll) ────────────────────────────────────────────────────
server.tool(
  "agent_status",
  "Get a real-time snapshot of one agent: their current run, recent issues, and last activity.",
  { agentId: z.string().describe("Agent UUID") },
  async ({ agentId }) => {
    const [runs, issues, live] = await Promise.all([
      get(cPath(`/heartbeat-runs?agentId=${agentId}&limit=5`)),
      get(cPath(`/issues?assigneeAgentId=${agentId}&limit=10`)),
      get(cPath("/live-runs")),
    ]);

    const liveRuns = Array.isArray(live.data) ? live.data.filter(r => r.agentId === agentId) : [];
    const runList  = Array.isArray(runs.data) ? runs.data : (runs.data?.runs || []);
    const issueList = Array.isArray(issues.data) ? issues.data : [];

    const lines = [
      `=== AGENT STATUS: ${agentId} ===`,
      ``,
      liveRuns.length > 0
        ? `🟢 CURRENTLY RUNNING\n${liveRuns.map(r => `  Run: ${r.id}`).join("\n")}`
        : "⚫ IDLE (no live runs)",
      ``,
      `RECENT RUNS (last 5)`,
      runList.length === 0 ? "  (none)" : runList.map(fmtRun).join("\n\n"),
      ``,
      `ASSIGNED ISSUES`,
      issueList.length === 0 ? "  (none)" : issueList.map(fmtIssue).join("\n\n"),
    ];

    return { content: [{ type: "text", text: lines.join("\n") }] };
  }
);

// ─── Start ────────────────────────────────────────────────────────────────────
const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[paperclip-mcp] Server running. Company: ${COMPANY_ID} @ ${BASE_URL}`);
