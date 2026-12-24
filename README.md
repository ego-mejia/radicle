<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img src="docs/images/logo.svg" alt="Radicle" width="320">
  </picture>
</p>

<p align="center">
  <b>The open source ticket tracker where people and AI agents work the same project.</b><br>
  Self-hosted · MCP built in · Inbox for your users · AGPLv3
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL v3" src="https://img.shields.io/badge/license-AGPLv3-4D7C0F?style=flat-square"></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-C6F432?style=flat-square&labelColor=1A2E05"></a>
  <img alt="MCP tools" src="https://img.shields.io/badge/MCP-203%20tools-C6F432?style=flat-square&labelColor=1A2E05">
  <a href="README.es.md"><img alt="Leer en español" src="https://img.shields.io/badge/lee%20en-espa%C3%B1ol-F1F2F4?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/images/board.png" alt="Radicle board" width="900">
</p>

> 🌱 **Radicle** is named after the radicle: the first root a seed puts out when it sprouts.

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Hi! I'm Radi, the green fellow in the corner of the app (and in the logo). I'll walk you through this README: look for my notes at the start of each section.


## Contents

- [Why Radicle](#-why-radicle)
- [Quick start](#-quick-start)
- [Meet Radi](#-meet-radi)
- [User guide](#-user-guide)
  - [1. Create your first project](#1-create-your-first-project)
  - [2. Add people](#2-add-people)
  - [3. Work with tickets](#3-work-with-tickets)
  - [4. Boards](#4-boards)
  - [5. Search with RQL](#5-search-with-rql)
  - [6. Sprints and backlog](#6-sprints-and-backlog)
  - [7. Timeline and milestones](#7-timeline-and-milestones)
  - [8. Reports and dashboards](#8-reports-and-dashboards)
  - [9. Inbox and public form](#9-inbox-and-public-form)
  - [10. Permissions, groups and restricted tickets](#10-permissions-groups-and-restricted-tickets)
  - [11. Single sign-on (SSO)](#11-single-sign-on-sso)
  - [12. Audit log](#12-audit-log)
  - [13. AI agents over MCP](#13-ai-agents-over-mcp)
  - [14. Keyboard, command palette and themes](#14-keyboard-command-palette-and-themes)
  - [15. Folio: your team's docs](#15-folio-your-teams-docs)
  - [16. Agents, skills and flows](#16-agents-skills-and-flows)
  - [17. Plan the work with your agents](#17-plan-the-work-with-your-agents)
  - [18. Branches and GitHub](#18-branches-and-github)
  - [19. Views, UI components and your notebook](#19-views-ui-components-and-your-notebook)
  - [20. Radicle in Orca](#20-radicle-in-orca)
- [Configuration](#%EF%B8%8F-configuration)
- [Architecture](#%EF%B8%8F-architecture)
- [Development](#%E2%80%8D-development)
- [Roadmap and known issues](#%EF%B8%8F-roadmap-and-known-issues)
- [Contributing](#-contributing)
- [License](#-license)

## ✨ Why Radicle

| | |
| --- | --- |
| 🤖 **Agents are teammates** | A Model Context Protocol (MCP) server ships inside the app. Claude, Cursor or any MCP client can take a ticket, move it, tick its checklist, log time and comment, and it all shows up in the history as done by that agent. |
| 🌿 **You decide, they do the work** | Agents with their own skills, prompts and flows, that you give to your Claude or Codex. What they propose waits in **To approve**. Radicle never calls a language model, so there is no AI key to paste. |
| 🔀 **See how it is going** | Milestones in waves, a map of what blocks what, a plan your Claude carries out and the branches of each ticket with their stage. In the app and drawn in your chat. |
| 📮 **Hear your users** | Every project can open a public form. Complaints and ideas land in an **Inbox**, you score them on an impact × effort matrix and turn the good ones into tasks or bugs. The sender follows it with a tracking code. |
| 🔒 **Serious access control** | Groups, a permission matrix per project, restricted tickets that are invisible everywhere (search, boards, reports, MCP), OpenID Connect SSO and an append-only audit log. |
| 🗺️ **Plan and see** | Kanban and Scrum boards, sprints, a timeline with forecasts, eleven agile and general reports and drag-and-drop dashboards. |
| 🟢 **A guide inside** | Radi, the mascot, answers how-to questions from the usage guide and shows you where things are, step by step. |
| 📚 **Docs next to the tickets** | **Folio**, the second app, keeps the team's documentation: spaces, a block editor, versions, per-page permissions, search by words or by meaning, real-time editing, templates, visual blocks, whiteboards and databases, links to Docket tickets, public pages, import from Confluence and Notion, export to PDF, Slack and Teams, webhooks, calendars, analytics, and an MCP so agents read and propose docs that an admin approves. |
| ⚡ **Fast to work in** | A query language (RQL), a command palette, keyboard shortcuts for everything and light and dark themes. In English and Spanish. |
| 🏠 **Yours** | One `docker compose up`. PostgreSQL, your server, your data. |

## 🚀 Quick start

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Three commands and you are in. The first visit asks you to create the instance admin.

You need Docker with Compose.

```bash
git clone https://github.com/ego-mejia/radicle.git
cd radicle
cp .env.example .env
# Required: a long random secret. It encrypts stored secrets and signs links.
echo "RADICLE_SECRET_KEY=$(openssl rand -hex 32)" >> .env
docker compose up -d
```

Open <http://localhost:8000>. The first visit shows a **setup** screen where you create the instance admin. People sign in with their email or their handle. Someone forgot their password? On the server run `docker compose exec app radicle reset-password monica`: it asks for the new one twice and closes that person's sessions. An admin can also set it with `PATCH /api/v1/users/monica`.

Three containers start: `app` (web app, REST API and MCP), `worker` (background jobs) and `db` (PostgreSQL 16). The REST API lives at `/api/v1` and its interactive docs at `/api/docs`.

> [!TIP]
> In production, put Radicle behind HTTPS and set `RADICLE_BASE_URL` to its public URL. Cookies switch to `Secure` on their own.

### On a Mac, without Docker

Radicle also comes as a Mac app (Apple Silicon, macOS 13 or later; searching your docs and skills by meaning needs macOS 14). It brings its own PostgreSQL and keeps your data in `~/Library/Application Support/Radicle/`. If you used it while it was called Gumball Factory, its first launch moves your data there.

1. Download `Radicle_0.2.0_aarch64.dmg` from the [latest release](https://github.com/ego-mejia/radicle/releases/latest) and drag **Radicle** to Applications. The release notes list its SHA-256 if you want to check it: `shasum -a 256 Radicle_0.2.0_aarch64.dmg`.
2. The app is not signed with an Apple Developer ID yet, so the first time you open it macOS blocks it. Go to **System Settings → Privacy & Security**, find the message about Radicle and click **Open Anyway**. On macOS 14 or earlier, right-clicking the app and choosing **Open** also works. You only do this once.

To build it yourself instead, you need Xcode's command line tools, Rust ([rustup](https://rustup.rs)), uv and Node:

```bash
desktop/scripts/build-mac.sh
open "desktop/src-tauri/target/release/bundle/dmg/Radicle_0.2.0_aarch64.dmg"
```

Radi hops on the start screen while it opens. There is no sign-in: the first launch creates the database and your account from your macOS user, and the app opens **To approve**. A password is optional. Set one in your profile only to sign in from a browser with your handle or email; the Mac app never asks for the current one, so forgetting it locks nobody out. Closing the window keeps Radicle in the Dock, and clicking the icon brings it back at once; ⌘Q quits and stops the database. While the app is open it lives at <http://127.0.0.1:47800>, so your Claude reaches its MCP at `http://127.0.0.1:47800/mcp`. PDF export works only with Docker for now. See [ADR 0048](docs/decisions/0048-app-de-mac-con-tauri-y-postgres-incluido.md) and [ADR 0051](docs/decisions/0051-app-de-mac-sin-iniciar-sesion-y-arranque-rapido.md).

Others can use the Radicle on your Mac too. Create their account in **Admin → People → New account**, turn on **Let people in from the local network** and send them the link. They open it from any browser on the same network while your Mac is on and Radicle is open. The network is off until you turn it on. The connection is not encrypted, so use it only on a network you trust. See [ADR 0071](docs/decisions/0071-cuentas-desde-la-app-de-mac-y-red-local.md).

## 🟢 Meet Radi

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** That's me! Click me in the bottom-right corner of any page and ask how to do something. My eyes follow your pointer, and I get a little bigger when you hover me.

Radi answers questions about using Radicle and shows you where things are.

- Radi answers from the built-in usage guide (English and Spanish) and offers a ready-made tour for the main topics: click **Show me** and a white cursor with a green glow moves to each button, opens pages and dialogs, highlights each field and explains it. It never clicks **Create**, **Save** or **Add** for you; it only points at them.
- **Help**, at the bottom of the left menu, shows what Radicle does: a card per feature that says what it is and how it is used. **Ask Radi for help** starts its tour, and the ones you finish stay marked.
- **Tours of your own.** Say in **Help** what you want to learn or teach and paste the prompt in your Claude: it writes the steps over MCP and Radi plays them on the real screen. A tour is yours until you let everyone see it, and it travels to another Radicle as a `.radicle` file.
- Radi calls no language model, and neither does the rest of Radicle: there is no key to paste. To ask about your own tickets and docs, connect Claude or any MCP client (see [Folio's MCP](#15-folio-your-teams-docs)); it reads them with your permissions.
- After each answer Radi shows the suggested questions again, so you can keep asking.

<p align="center">
  <img src="docs/images/radi-chat.png" alt="Radi answering in the chat" width="49%">
  <img src="docs/images/radi-tour.png" alt="Radi's tour explaining the create project dialog" width="49%">
</p>

<p align="center"><img src="docs/images/help.png" alt="Help, with a card per feature" width="820"></p>

Radi can only point at a fixed catalog of places in the app. The guide it answers from lives in `backend/radicle/docket/services/assistant/guide/`.

## 📖 User guide

### 1. Create your first project

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Ask me "how do I create a project?" and I'll take you to the button and explain every field of the dialog.

From **Projects**, click **Create project**. Give it a name and a short **key** (2 to 10 uppercase letters or digits, like `PAY`). Every ticket gets the key as a prefix (`PAY-12`), and it cannot change later.

Pick a **template**. It brings the workflows (statuses and transitions for Task, Bug and Draft), custom fields and policies. Choose **Linked** to keep receiving the template's changes, or **Independent** to copy it once and edit it freely.

<p align="center"><img src="docs/images/create-project.png" alt="Create project dialog" width="820"></p>

Then, in the project's **Settings**, add **Areas** (Backend, Mobile, Legal...) and **Milestones** (V1, V2...). Every task and bug belongs to an area; milestones are optional. Give each area a color and an icon (click the square next to its name): they show on board cards, swimlanes and the timeline.

To rename a project, change its description or pick its color, hover its card in **Projects** and click the pencil. The color marks its key in the sidebar and its bars in Planning. The key never changes. Projects are never deleted: a project admin can **Archive** one in **Settings → General**, which keeps it read-only with all its history.

### 2. Add people

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Projects are better with company. Here is how to bring people, groups and agents in.

An instance admin creates each person's account in **Admin → People → New account** and sends them the link it gives. The person opens it, makes a password and is in. The link works once and lasts 7 days; **New link** makes another, also for someone who forgot their password. People can also arrive through [SSO](#11-single-sign-on-sso). To give them access to a project, open **Settings → Members**, search for a person, agent or group in the dropdown, pick a role and click **Add**. Change a role from the dropdown on each row:

| Role | Can |
| --- | --- |
| **Viewer** | Read everything in the project and vote. |
| **Member** | Everything a viewer can, plus create, edit, move and comment on tickets. |
| **Admin** | Everything, plus manage members, settings, workflows and permissions. |

<p align="center"><img src="docs/images/members.png" alt="Project members" width="820"></p>

For teams, create a **group** in **Admin → Groups** (for example `legal-team`) and give the group a role in the project. Everyone in it gets access at once, and so does anyone who joins the group later. When someone has several roles (direct and through groups), the highest one wins.

AI agents are added the same way: see [AI agents over MCP](#13-ai-agents-over-mcp).

### 3. Work with tickets

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Tickets are where the work lives. Press <kbd>c</kbd> anywhere to create one.

Press <kbd>c</kbd> or click **Create ticket**. There are three types:

- **Task**: work to do.
- **Bug**: something broken.
- **Draft**: an idea or request that is not decided yet. Drafts live in the [Inbox](#9-inbox-and-public-form).

<p align="center"><img src="docs/images/ticket.png" alt="A ticket with checklist, link, comments and time" width="820"></p>

A ticket has a markdown description with a **checklist**, plus priority, area, milestone, assignee, collaborators, dates, estimate, tags and a parent. Below that you find attachments (images are resized for you), subtickets, links (`blocks`, `relates to`, `duplicates`, `clones`), comments with `@mentions` and reactions, and the full **history**.

- **Move it** with the status button. Workflows can ask for a resolution, a comment or a finished checklist before a transition.
- **Log time** with **Log time**. Spent and remaining hours update right away.
- **Vote** with 🙋 to show it matters to you.
- From the **⋯** menu you can clone it, move it to another project or delete it (admins can restore deleted tickets).

<p align="center"><img src="docs/images/ticket-history.png" alt="Ticket history" width="820"></p>

### 4. Boards

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Drag a card and drop it where you want it: it stays right there and glows. Drop it in Done and it shines brighter!

Each project starts with a Kanban board called **Main**, with **To Do**, **In Progress**, **In Review** and **Done**. Drag cards between columns and they land exactly where you drop them; a moved card flashes once, and one that reaches a done column flashes brighter. Dropping a card in **Done** closes it as *Done* without asking; pick *Won't do* or *Duplicate* from the ticket itself. Quick filters (**My tickets**, **Only bugs**, `#backlog`, **Blocked**) and the filter bar narrow it down.

Cards show their area (with its icon) and milestone like Jira's labels, plus how many subtickets they have. Click the area or milestone on a card to change it from a menu, without opening the ticket.

**Swimlanes** split the board into rows by area, assignee, priority, milestone, parent or type, like several boards stacked. Click a row header to fold it, or use **Collapse all**; Radicle remembers which rows you folded.

<p align="center">
  <img src="docs/images/board-lanes.png" alt="Board with swimlanes by area" width="49%">
  <img src="docs/images/board-dark.png" alt="Board in dark mode" width="49%">
</p>

Admins create more boards with **New board** and set them up in **Configure**:

- **Source**: an RQL query, so a board can cover one area or several projects.
- **Columns**: by status or by category, with **WIP limits**. Soft limits turn the column red; hard limits block the move (an admin can force it).
- **Card fields** and **quick filters**.

### 5. Search with RQL

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Want something precise? RQL finds it. In **List**, the **Filter** button builds simple queries for you.

RQL (Radicle Query Language) works in the search bar, in **List**, in boards and in saved filters:

```text
type = bug AND priority >= high AND assignee = currentUser()
project IN (PA, MOB) AND category != done ORDER BY due ASC
text ~ "checkout" AND updated >= -7d
sprint = active AND #backlog
classification = complaint AND origin = user ORDER BY votes DESC
```

Mistakes are underlined in place, with what was expected, and the editor autocompletes fields and values. Save a query as a **filter** to reuse it, share it or put it on a dashboard. Agents read the full guide as the MCP resource `radicle://guide/rql`.

**List** shows tickets in a table. Click **Filter** above it to filter by type, status, priority, assignee, area or milestone without writing RQL (each filter is a chip you can remove), **Group by** to split the rows into groups you can fold, and **Saved filters** to reuse queries. Tickets with subtickets have an arrow that opens their tasks and bugs right below them.

<p align="center">
  <img src="docs/images/list-filters.png" alt="List with the filter menu" width="49%">
  <img src="docs/images/list-rql.png" alt="List with an RQL query" width="49%">
</p>

### 6. Sprints and backlog

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Planning in sprints? You need a Scrum board first; ask me and I'll show you where.

Create a board of kind **Scrum** to plan in sprints. Then, in **Backlog**:

1. Click **New sprint** and set a goal, dates and capacity in hours.
2. Drag tickets in. The bar shows committed hours against capacity and warns about tickets without an estimate.
3. **Start sprint**. What is inside becomes the commitment.
4. **Complete sprint**. Unfinished tickets go back to the backlog (tagged `#backlog`) or to the next sprint, and the sprint report is saved.

<p align="center"><img src="docs/images/backlog.png" alt="Backlog with an active and a future sprint" width="820"></p>

### 7. Timeline and milestones

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** My favorite part: when the last ticket of a milestone is done, I throw a party.

**Timeline** draws tickets over time, grouped by milestone or area, by week, month or quarter. Drag a bar to change its dates, or drag a ticket from **Without dates** onto the timeline to give it some. A ticket with only a due date gets a faded bar from the day it was created (one with only a start date, a faded bar as long as its estimate) until you set both dates. Impossible dependencies (a ticket that starts before what blocks it ends) turn red, and milestones show their forecast.

<p align="center"><img src="docs/images/timeline.png" alt="Timeline" width="820"></p>

**Milestones** are goals with an optional target date, like a release. When the last open ticket of a milestone reaches done, Radicle celebrates: confetti, Radi cheering and the numbers behind it (tickets shipped, hours invested, bugs squashed, tasks, ideas, days to ship, and the people and AI agents who did it). **Share on LinkedIn** copies a ready-made image to your clipboard and opens a post with the text filled in; **Download image** saves it.

<p align="center">
  <img src="docs/images/milestone-celebration.png" alt="Milestone celebration" width="49%">
  <img src="docs/images/milestone-card.png" alt="Image to share on LinkedIn" width="49%">
</p>

### 8. Reports and dashboards

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Numbers, charts and a CSV for each one. Every person only sees the tickets they may see.

**Reports** has burndown, burnup, velocity, cumulative flow, control chart, sprint report, created vs resolved, distribution, milestone progress (with a forecast and an "at risk" flag), time and estimated vs real. Each one comes with its data table and **Export CSV**.

<p align="center"><img src="docs/images/reports.png" alt="Cumulative flow report" width="820"></p>

**Dashboards** put widgets on a grid you arrange by dragging: counts, distributions, milestone progress, burndown, blocked tickets, filter results and markdown notes. A dashboard can be private, shared with a project or shared with the whole instance, and everyone sees only the tickets they are allowed to see. Each project has its own **Summary** dashboard.

<p align="center"><img src="docs/images/summary.png" alt="Project summary dashboard" width="820"></p>

### 9. Inbox and public form

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Your users can tell you what they think, even without an account. Their ideas land here.

The **Inbox** collects Drafts: ideas from the team, requests from agents, and complaints, suggestions and ideas from people **without an account** who use the public form.

<p align="center"><img src="docs/images/inbox-flow.svg" alt="From feedback to ticket" width="900"></p>

**Open the public form.** In **Settings → Inbox**, switch it on and choose the slug, the texts, which kinds people can send, whether email is required, attachments and the captcha. ALTCHA is the default and needs no third party; Turnstile and hCaptcha also work. Then share the link: `https://your-radicle/b/<slug>`.

<p align="center">
  <img src="docs/images/public-form.png" alt="Public form" width="49%">
  <img src="docs/images/public-tracking.png" alt="Tracking page" width="49%">
</p>

Every submission gets a **tracking code**. The tracking page shows its state (Received, In review, Accepted or Closed) and your public note, never internal details. A honeypot, rate limits, a minimum fill time and link limits keep spam out.

**Triage.** The Inbox has tabs for New, In review, Approved and Discarded, with filters by classification and origin.

- Score each item with **Impact** and **Effort** (1 to 5).
- Switch to **Matrix** to see the quick wins at a glance. Drag a dot to rescore it.
- **Approve and convert** turns the Draft into a Task or Bug in the same ticket, so votes, comments and history stay.
- **Mark duplicate** moves its voters to the original. **Discard** can leave a note for the sender.

<p align="center">
  <img src="docs/images/inbox.png" alt="Inbox table" width="49%">
  <img src="docs/images/inbox-matrix.png" alt="Impact by effort matrix" width="49%">
</p>

### 10. Permissions, groups and restricted tickets

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Who sees what, and who can do what. Restricted tickets are invisible everywhere, even to me.

<p align="center"><img src="docs/images/access-model.svg" alt="Who can see and do what" width="900"></p>

- **Permission matrix** (**Settings → Permissions**): switch each of the 20 permissions on or off for members and viewers. They cover creating, editing, moving and deleting tickets, comments, attachments, time, votes, links, security and inbox triage. The same rule applies in the UI (buttons disappear), the API (403 naming the missing permission) and MCP.
- **Security levels** (**Settings → Levels**): create a level like *Legal confidential* and grant it to groups or people. A ticket with that level does not exist for anyone else: not in search, boards, reports, dashboards, links, history or MCP. If you want, its reporter, assignee and collaborators can still see it.

<p align="center">
  <img src="docs/images/permissions.png" alt="Permission matrix" width="49%">
  <img src="docs/images/security-levels.png" alt="Security levels" width="49%">
</p>

### 11. Single sign-on (SSO)

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Let people sign in with the account they already have.

In **Admin → SSO**, add OpenID Connect providers (Google, Microsoft Entra ID, Okta, Keycloak, Authentik...) with their issuer URL, client ID and secret. Register the callback URL shown in the form with your provider.

- **Allowed domains** decide who gets an account automatically. An existing account with the same verified email is linked.
- **Group mapping** syncs the provider's groups with Radicle groups on every sign-in. Only mapped groups are touched.
- In **Admin → Settings** you can turn off password sign-in. The first instance admin can still sign in with a password: that is your way back in if the provider fails.

<p align="center"><img src="docs/images/sso.png" alt="SSO providers" width="820"></p>

### 12. Audit log

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Every administrative change, written down forever. Nobody can edit it, not even admins.

**Admin → Audit log** records 39 kinds of administrative actions: users, tokens, agents, projects, members, groups, permissions, security levels, deletions, moves, bulk edits, templates, workflows, Inbox settings and SSO. Each entry says who, when, from which IP, and what changed (before and after). Filter by person, action, project and dates, and export to CSV. Project admins see their projects' entries in **Settings → Audit log**.

The log is **append-only**: the database itself rejects updates and deletes. Entries older than `RADICLE_AUDIT_RETENTION_DAYS` (730 by default) are purged.

<p align="center"><img src="docs/images/audit.png" alt="Audit log" width="820"></p>

### 13. AI agents over MCP

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Agents are teammates here, just like me. Give them a token and a project and they get to work.

Agents are users of kind *agent*, with their own handle, tokens, history and permissions.

1. Go to **Admin → People → New account**, choose **Agent (LLM or worker)** and copy the token (`rdc_...`). It is shown only once, together with ready-to-paste MCP snippets. (**Admin → Agents → New agent** does the same.)
2. Choose what it may do over MCP. Leave **All tools** on, pick **Read only**, or tick the exact tools: for example, a triage bot that can only read and score the Inbox.
3. Add the agent to a project in **Settings → Members**, usually as **Member**.
4. Connect your MCP client.

<p align="center"><img src="docs/images/agent-mcp-permissions.png" alt="MCP permissions of an agent" width="820"></p>

You can change an agent's tools any time with **MCP permissions** in People or Agents. Tools that are off disappear from the agent's tool list and are refused if called. They add to the project permissions and security levels; they never replace them. Every change is recorded in the audit log.

**Claude Code**

```bash
claude mcp add --transport http radicle http://localhost:8000/mcp \
  --header "Authorization: Bearer rdc_xxxxxxxx"
```

**Clients with a JSON config** (Orca, Cursor, VS Code...)

```json
{
  "mcpServers": {
    "radicle": {
      "type": "http",
      "url": "http://localhost:8000/mcp",
      "headers": { "Authorization": "Bearer rdc_xxxxxxxx" }
    }
  }
}
```

**Claude Desktop.** Its config file only starts programs, so [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) is the bridge (it needs Node). Open **Settings → Developer → Edit Config**, paste this and restart it:

```json
{
  "mcpServers": {
    "radicle": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8000/mcp", "--header", "Authorization: Bearer rdc_xxxxxxxx"]
    }
  }
}
```

**UI components** shows these steps with the address of your own Radicle. In Orca, add it in **Settings → Skills & MCP → MCP servers**.

<details>
<summary><b>All 146 tools</b></summary>

| Group | Tools |
| --- | --- |
| Context | `whoami`, `list_projects`, `get_project`, `get_ticket_schema`, `get_project_context` |
| Find work | `search_tickets`, `my_tickets`, `next_ticket`, `list_fixes`, `list_filters`, `run_filter`, `save_filter` |
| Tickets | `get_ticket`, `create_ticket`, `update_ticket`, `get_transitions`, `transition_ticket`, `change_ticket_type`, `set_checklist_item`, `clone_ticket`, `move_ticket`, `bulk_update`, `rank_ticket`, `get_history` |
| Collaboration | `add_comment`, `list_comments`, `link_tickets`, `unlink_tickets`, `add_collaborator`, `remove_collaborator`, `invite_person` |
| Files and time | `upload_attachment`, `list_attachments`, `read_attachment`, `log_work`, `list_worklogs` |
| Planning | `create_area`, `update_area`, `get_tag_catalog`, `set_tag_catalog`, `add_repo`, `update_repo`, `remove_repo`, `create_milestone`, `update_milestone`, `list_boards`, `get_board`, `list_sprints`, `get_sprint`, `add_to_sprint`, `remove_from_sprint`, `start_sprint`, `complete_sprint`, `get_milestone_progress`, `get_milestone_waves`, `plan_tickets`, `get_planning`, `list_planning_views`, `get_planning_table`, `save_planning_view`, `share_planning_view`, `get_report`, `get_report_numbers`, `get_calibrated_estimate`, `propose_estimate`, `decide_estimate` |
| Inbox | `list_inbox`, `score_inbox_item`, `approve_inbox_item`, `discard_inbox_item`, `mark_inbox_duplicate` |
| Agents and prompts | `list_approvals`, `get_prompt`, `propose_prompt_version`, `approve_prompt_version`, `add_eval_case`, `run_prompt_eval`, `update_agent_profile`, `list_agent_tasks`, `get_agent_history`, `export_agent`, `export_bundle`, `import_bundle` |
| Skills | `list_skills`, `search_skills`, `get_skill`, `create_skill`, `update_skill_file`, `submit_skill_version`, `list_corrections`, `run_skill_test`, `approve_skill_version`, `assign_skill`, `allow_skill`, `list_skill_packs`, `add_skill_pack`, `install_skill_pack`, `update_skill_pack`, `uninstall_skill_pack` |
| Flows | `list_flows`, `get_flow`, `create_flow`, `copy_flow`, `update_flow`, `publish_flow_version`, `set_flow_trigger`, `flow_workflow`, `start_flow`, `run_flow_now`, `list_flow_runs`, `get_flow_run`, `start_step`, `finish_step`, `ask_human`, `review_step`, `cancel_flow_run` |
| GitHub | `list_github_items`, `link_github_item`, `unlink_github_item`, `open_github_issue`, `list_branches`, `report_branches`, `link_branch`, `update_branch`, `open_pull_request` |
| Notebook | `list_notes`, `get_notebook_summary`, `add_notes`, `update_note`, `close_note`, `reopen_note`, `start_note`, `delete_note`, `attach_note_image` |
| Views | `list_view_blocks`, `compose_view`, `save_view`, `update_view`, `show_view`, `list_views`, `share_view` |
| Tours in Help | `list_tour_targets`, `create_tour`, `list_tours`, `update_tour`, `delete_tour` |

Resources: `radicle://guide/rql` and `radicle://projects/{key}/schema`. Agents follow the same permission matrix and security levels as people, and can be limited to some of these tools. `GET /api/v1/mcp/tools` lists them with their group and whether they only read.

</details>

**Folio** has its own MCP server at `/mcp/folio`, with the same tokens; its tools are in [Folio's MCP](#15-folio-your-teams-docs). Nine of them are also on `/mcp`, so your chat needs no second connection: `search_visuals`, `get_visual` and `save_visual` for visuals, `scan_space`, `get_page` and `propose_cleanup` to tidy your docs, `save_report` for reports, and `get_milestone_plan` and `save_milestone_plan` for the plan of a milestone.

### 14. Keyboard, command palette and themes

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Hands on the keyboard? Press <kbd>?</kbd> to see every shortcut.

Press <kbd>?</kbd> to see every shortcut. The main ones:

| Keys | Action |
| --- | --- |
| <kbd>⌘</kbd> <kbd>K</kbd> | Command palette: tickets, projects, filters and actions |
| <kbd>c</kbd> | Create ticket |
| <kbd>/</kbd> | Search |
| <kbd>g</kbd> <kbd>p</kbd> · <kbd>g</kbd> <kbd>m</kbd> | Go to projects · my tickets |
| <kbd>j</kbd> / <kbd>k</kbd> | Move through lists and boards |
| <kbd>e</kbd> <kbd>a</kbd> <kbd>m</kbd> <kbd>l</kbd> <kbd>p</kbd> | On a ticket: edit title, assign to me, move, tags, priority |

<p align="center"><img src="docs/images/command-palette.png" alt="Command palette" width="820"></p>

Switch between light and dark with the moon button, and between English and Spanish in your profile or from the palette. You can turn shortcuts off in your profile.

**Use it as a desktop app.** On a Mac, download the native app (see [On a Mac, without Docker](#on-a-mac-without-docker)): it runs everything locally, with Radi in the Dock. To keep using a server instead, install it from the browser: in Chrome click **Install** in the address bar, or in Safari choose **File → Add to Dock**.

### 15. Folio: your team's docs

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Docs is where your team writes. It sits in the same sidebar as Tickets: click **Docs**.

In the app it is called **Docs** and the ticket tracker **Tickets**; in the code and the API they are still Folio and Docket. Both share people, groups, agents and the sign-in.

<p align="center"><img src="docs/images/folio-home.png" alt="Folio home" width="900"></p>

- **Navigation.** The app's one sidebar: Docs opens its home, search, For you, My tasks, Approvals, Favorites and your spaces. On a phone it opens as a drawer.
- **Home.** The projects at a glance, as small cards that open each one, then a table of the docs that changed last in every project: page, project, status and when. **Write** starts a page or a blog post in any space where you can create.
- **Spaces.** Each space opens on its front page: what it holds, its pages and folders, who takes part (admins ringed in lime), a search inside the space and its sections: **Specs**, **Architecture decisions**, **Guides** and **Docs**, which space admins can show, hide and reorder. Specs filter by Docket project and then its features; decisions show the current ones first. **Manage** opens the space's pages, permissions, sections and settings. Everyone also has a personal space.

<p align="center">
  <img src="docs/images/folio-space.png" alt="A space's front page with its sections" width="49%">
  <img src="docs/images/folio-specs.png" alt="Specs filtered by project, then by its features" width="49%">
</p>

<p align="center">
  <img src="docs/images/folio-decisions.png" alt="Architecture decisions, current ones first" width="49%">
  <img src="docs/images/folio-guides.png" alt="Guides with a getting-started path" width="49%">
</p>

- **Radi in Folio.** Radi's green button sits bottom right in Folio too. On the Docs section, a dark card from Radi tells you when a reference page went stale and offers to update it.
- **Manage.** **Manage** on a space opens its admin mode: pages, permissions, which sections show and in what order, and settings.

<p align="center">
  <img src="docs/images/folio-docs-radi.png" alt="Docs grouped by module" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-manage.png" alt="A space's admin mode" width="49%">
  <img src="docs/images/folio-reader-nav.png" alt="Reading a page with its path, index and previous and next" width="49%">
</p>
<p align="center"><img src="docs/images/folio-mobile.png" alt="Folio's sidebar as a drawer on a phone" width="300"></p>

- **Reading.** Pages read like a magazine, with a path back to their space and section, previous and next in their folder, an "On this page" index, the owner, status, type, language and labels. **Focus mode** leaves just the text and a progress bar, and it remembers your choice. Light and dark, like the rest of Radicle.
- **Writing.** A full-screen editor saves your draft as you type. Press <kbd>/</kbd> for any block (headings, lists, checklists, tables, code, panels, expands, columns, images, files and video), or write Markdown shortcuts. Paste or drop images to upload them.

<p align="center">
  <img src="docs/images/folio-editor.png" alt="The editor with the / menu" width="49%">
  <img src="docs/images/folio-publish.png" alt="Publishing with metadata" width="49%">
</p>

- **Publishing.** Every page carries the metadata your team needs: a description, document type, labels, owner, audiences and language. Publishing checks them field by field. Each publish is an immutable version: compare any two and restore an old one, which becomes a new version.
- **Status.** Owners mark a page *In review* or *Verified*; verification expires after the space's days (90 by default) and the page turns *Outdated*, and its owner is told. Search lifts verified pages and lowers outdated ones.
- **Permissions.** Global roles (reader, creator, admin) in **Folio → Admin**, permissions per space, and restrictions per page. A restricted page and everything under it disappear for everyone else: tree, search, RQL, the home and the MCP.
- **Agents and approval.** Agents write over MCP like anyone else, but what they publish waits in **Approvals** until a Folio admin approves it or rejects it with a comment for the agent.

<p align="center">
  <img src="docs/images/folio-history.png" alt="History with a diff between versions" width="49%">
  <img src="docs/images/folio-approvals.png" alt="The approval queue" width="49%">
</p>

- **Write together.** Everyone editing a page writes in it at the same time: you see their carets and selections in their color, who is in the document, and their mouse with their name. An agent editing over REST or MCP shows up as "is writing". Publishing takes what is on screen.
- **Live docs.** For meeting notes and running logs: always editable, never published. Folio takes a snapshot every 10 minutes with who wrote since the last one; **Snapshots** shows them and restores any. Agents use `create_live_doc` and `append_to_live_doc`.
- **Comments.** Comment at the foot of a page, or select text and press **Comment** to anchor a thread to that sentence: it stays put while people edit around it, and if the text is deleted the thread is marked orphaned with its quote. Reply, mention with `@`, resolve and reopen. Commenting is the space's `comment` permission.
- **Notifications.** The bell shows mentions, comments, shares, tasks and agents' submissions as they happen; **Profile → Notifications** picks, per kind, in the app and by email. You never hear about your own actions.
- **Tasks and the social bits.** React to pages and comments, follow a page, star it, share it with a message. Action items (`/` → Action item) have an assignee and a due date and land in **My tasks**, grouped by overdue, today, upcoming and no date; checking one there checks it in the document.
- **Organize and keep docs fresh.** Move, copy and archive pages from their menu (the space's **Archived** section restores them), or send them to its **Trash**, which never empties by itself; both are in **Manage**. **Favorites**, **Recents** and **For you** take you back to what matters.

<p align="center">
  <img src="docs/images/folio-realtime.png" alt="Two people editing the same page, with a named caret" width="49%">
  <img src="docs/images/folio-comments.png" alt="An inline comment thread beside its quote" width="49%">
</p>
<p align="center"><img src="docs/images/folio-tasks.png" alt="My tasks grouped by due date" width="820"></p>

- **Templates.** Start a page from a template (Build spec, Decision log, How-to, Meeting notes, Product requirements, Retrospective) or a whole space from a space template such as **Equipo de ingeniería** (an engineering team), with its folders and pages. Folio admins edit them in **Folio → Admin → Templates**.
- **The home, your way.** **Folio → Admin → Home** is a 12-column grid: add featured posts, announcements, lists by space or label, RQL queries, For you, the most read and text, then preview and publish. Each reader only sees what they can read.
- **Visual blocks.** From `/`: Mermaid diagrams, charts (also from the table above them), timelines, side-by-side comparisons, KaTeX formulas, a live list of pages by label, and the **Visual** block for your own animated SVG or HTML, sandboxed and following the light or dark theme. Agents add them over MCP (`insert_visual`, `insert_diagram`, `insert_chart`, `insert_timeline`).
- **Visuals you can find.** Each space has a **Visuals** section with the diagrams, images, charts and interactive drawings of its pages. Add one from a file or its code (SVG, HTML, Mermaid or a chart), with a description, a type, a project and tags; the date and the author fill themselves in. Search finds them by what they show, like any doc. Ask your agent "do we have a diagram of how an order is paid?" and the closest ones come as a carousel in the chat: pick one and it knows which. In Claude Code the same answer comes as a list. Tools: `search_visuals`, `get_visual` and `save_visual` ([ADR 0076](docs/decisions/0076-los-visuales-se-buscan-por-lo-que-muestran.md)).
- **UI catalog.** Each space has a **UI** section with the buttons, cards, forms and colors of your product: a live preview by day and by night and in every state, the code to copy, when to use each one and its tokens. Start with eight of Radicle's and change them, or write yours as pages of type `ui-element`. Agents read it over MCP before they write a screen (`get_ui_catalog`, `get_ui_element`) and can propose elements that a person approves (`save_ui_element`) ([ADR 0068](docs/decisions/0068-elementos-de-ui-en-docs.md)).
- **Whiteboards and databases.** Draw together on an Excalidraw whiteboard and drop it into any page. A database keeps rows with typed columns, seen as a table, cards or a board you drag cards across; embed any view in a page.
- **Embeds.** Paste a YouTube or Figma link on its own line and it plays in the page; other links become a card with their preview.
- **Tickets inside docs.** Paste a Docket key or link and it becomes a chip with the ticket's live status and assignee; the **Ticket table** block lists the tickets of a Docket RQL query. Select text and press **Create ticket** (or use the button on an action item) to open a ticket linked to that section. Each ticket in Docket has a **Docs** panel with the docs that mention or link it, and each milestone lists the docs that name it in their publishing metadata.
- **From a build spec to its tickets.** On a build spec, **Create tickets** finds the deliverables (the deliverables table or numbered headings) and makes one Docket task per deliverable, with its acceptance criteria as a checklist and a link back to its section. Running it again only adds new ones. The **Ticket progress** block (`::progress{}`) shows each ticket's status, assignee and checklist live.
- **Ask your docs from Claude.** Radicle calls no language model: your MCP client does the reading and writing. Five prompts of `/mcp/folio` say how: `ask_your_docs` answers citing the section of each claim, `summarize_page`, `rewrite_page`, `review_before_publishing` suggests a description, labels and document type, and `build_glossary` proposes terms. Changes land in a draft or in the approvals inbox, never straight on the published page.
- **Glossary.** Terms approved by an admin show their definition when you hover over them in any page. People write them, or your MCP client suggests them with `suggest_glossary_terms`.

<p align="center">
  <img src="docs/images/folio-visual.png" alt="A Mermaid diagram and a table in a page" width="49%">
  <img src="docs/images/folio-database.png" alt="A database seen as a board grouped by status" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-build-spec.png" alt="A build spec's deliverables and the live progress of their Docket tickets" width="49%">
</p>

- **Public pages.** **Share → Public link** gives a page or a whole space a read-only link that opens without an account, in the magazine view, with no people data and hidden from search engines by default. Restricted pages never show through it, and **Revoke** turns it into a 404. Only the space's admins create them.
- **Export.** **Export** on a page or a space downloads a PDF that looks like the reader (printed by headless Chromium, so visuals, diagrams and formulas come out as on screen), a Word file, a static HTML site that opens from disk, or Markdown with front matter. Build with `--build-arg PDF=false` to leave Chromium out (about 290 MB).
- **Import.** **Folio → Admin → Import** brings in a Confluence space (HTML export), a Notion export (Markdown and CSV, where CSVs become databases), Word files or folders of Markdown. A dry run shows every page, its authors (matched by email), labels and files before anything is created; pages arrive as drafts, and importing the same export again into the same space updates them instead of duplicating them.
- **Covers.** A space and each of its pages take a cover: a color, a gradient, an image from the gallery, your own, or an Unsplash photo with its author's credit. Unsplash stays off until an admin adds an access key in **Admin → Integrations**. Over MCP: `list_covers` and `set_cover`.
- **Slack, Teams, webhooks and rules.** **Admin → Integrations** posts what happens in a space to Slack or Teams channels, answers `/radicle search` as the person asking, and previews Folio links pasted in Slack for people who can see them. Webhooks send signed events (`page.published`, `page.outdated`, `submission.created`…) with retries and a delivery log. Automation rules run on an event or a schedule and notify a channel or a person, change a page's status, add a label, open a Docket ticket or archive; one ready-made rule tells a channel when a page goes out of date.
- **Calendars.** Each space can have calendars with month and week views, events by category (release, vacation, on-call…), people, and the milestones of Docket projects. Subscribe from Google Calendar or Outlook with its iCal link, or embed a calendar in a page or on the home.
- **Plugins.** **Admin → Plugins** installs JSON plugins that add editor blocks, drawn in the same sandbox as the Visual block (no network, no access to the page). The **Countdown** example installs with one click.
- **Analytics.** Owners and space admins see each page's views, unique readers and reading time; **Folio → Admin → Analytics** shows the most read pages and active spaces, the searches that found nothing and the chat questions without an answer: what to document next. Agents get the same list with `get_search_gaps`.

<p align="center">
  <img src="docs/images/folio-public.png" alt="A page opened through its public link, without an account" width="49%">
  <img src="docs/images/folio-import.png" alt="The dry run of a Confluence import" width="49%">
</p>
<p align="center">
  <img src="docs/images/folio-integrations.png" alt="Admin, Integrations: Slack, webhooks and automation rules" width="49%">
  <img src="docs/images/folio-calendar.png" alt="A space's release calendar with Docket milestones" width="49%">
</p>

- **Search.** Type a question in the bar at the top and Folio finds the section that answers it, in English and Spanish. Hybrid search mixes words and meaning (with a local search model); filters narrow it by space, type, document type, language or label. The same RQL as Docket queries docs: `space = ai-tools AND #onboarding AND published >= -30d ORDER BY published DESC`.

<p align="center"><img src="docs/images/folio-search.png" alt="Search results with highlighted matches" width="820"></p>

- **Search models.** **Folio → Admin → Search models** downloads an embedding model from Hugging Face and runs it on your machine: your docs stay there and nothing downloads until an admin asks for it. Without one, search uses words only. If you use [Ollama](https://ollama.com), turn it on there to search with Qwen3 Embedding 4B or EmbeddingGemma, which find more; it is off by default and only the Ollama on the same computer is accepted.
- **Folio's MCP.** `/mcp/folio` takes the same tokens as `/mcp`. Agents search (`search_docs`, `query_docs`), read pages in Markdown (`get_page`), learn what publishing needs (`get_metadata_schema`), write (`create_page`, `update_draft`) and send for approval (`submit_for_publication`, `list_my_submissions`). They also link docs to tickets (`link_ticket`, `get_docs_for_ticket`) and turn a build spec into tickets (`create_tickets_from_build_spec`, a dry run unless `dry_run=false`). They export a page (`export_page`), read and add calendar events (`list_calendar_events`, `add_calendar_event`) and see a page's readers and what people search without finding (`get_page_analytics`, `get_search_gaps`). Eight prompts tell your client what to do: the five above, and three for an agent working in a codebase (`weekly_changes_post`, `document_module` and `build_spec_from_discussion`), which end waiting for approval. Admins pick which Folio tools each agent may use, as with Docket's.

```bash
claude mcp add --transport http radicle-folio https://radicle.example.com/mcp/folio \
  --header "Authorization: Bearer rdc_your_agent_token"
```

### 16. Agents, skills and flows

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Agents get work done; you decide what goes live. Everything they propose waits for you in **To approve**.

The sidebar starts with **To approve**, **Notebook**, **Planning**, **Tickets** and **Docs**, then the **Agents** group (Agents, Skills, Prompts, Flows and UI components), your projects and saved views, with **Help** at the bottom. Counts show what waits for you. Signing in, the logo and the Mac app open **To approve**. On a phone a bottom bar holds To approve, Planning, Tickets and **More**, which opens the sidebar. Radi is not in the sidebar: open its chat from its button at the bottom right, or with **Talk to Radi** in ⌘K.

**To approve.** One inbox for what waits for a person: proposed prompt versions, skill versions in review, Docs pages agents sent to publish, new estimates and flow stages waiting for you (approve or send back, or answer an agent's question). Each item shows its change against what is in use, line by line. Move with <kbd>j</kbd> and <kbd>k</kbd>, approve with <kbd>a</kbd> and reject with <kbd>c</kbd>. Agents read the same list with `list_approvals`.

<p align="center"><img src="docs/images/approvals.png" alt="To approve, with the change line by line" width="820"></p>

#### Your agents

<p align="center">
  <img src="docs/images/agents.png" alt="The agents of a Radicle" width="49%">
  <img src="docs/images/agent-skills.png" alt="Choosing the skills of an agent" width="49%">
</p>

- **Agents.** Every agent in a row, with what it is working on, drawn like Radi in its own color and with its own sprout: two leaves, a bolt, pixels, a magnifier, a feather or a fan. Its role suggests one; an instance admin picks another on the agent's page. An agent's page has its tickets, its prompt, its MCP permissions and its standing tasks. **Skills** shows every skill as a card, with search and a filter by kind: a click gives it to the agent or takes it away, and its folder has it at once. **History** says what changed in the agent, when and who did it. **New agent** creates one with its token.
- **An agent is a folder.** Radicle never calls a model or runs an agent: Claude, Codex or any MCP client does the work. `export_agent`, `GET /api/v1/agents/{handle}/folder` and `GET /api/v1/agents/{handle}/folder.zip` hand over the agent as an ICM folder: `AGENTS.md`, `CONTEXT.md`, the approved prompt and every version, approved skills, permissions, standing tasks, the eval set and `agent.json`. It never includes a token.
- **Over MCP.** The **Agents and prompts** and **Skills** groups add 28 tools: agents propose prompt versions (`propose_prompt_version`), write and test skills (`update_skill_file`, `run_skill_test`, `submit_skill_version`) and record eval runs (`run_prompt_eval`). Approving needs a human instance admin; an agent can never approve its own work.
- **Share as a .radicle file.** **Share** on an agent, a skill or the Prompts page downloads a `.radicle` file: a zip with `manifest.json` and the files as they are (ADR 0054). Another Radicle imports it with **Import .radicle** on the Agents or Skills page, or by dropping the file anywhere in the app. It first shows what the file brings and what it will create, update or leave as it is; every prompt and skill version then waits in To approve, and importing the same file twice changes nothing. Over MCP: `export_bundle` and `import_bundle`. A file never carries tokens, keys, emails or ticket data, and the reader refuses zip bombs and paths that leave the file.

#### The agents that come with Radicle

**Agents that come with Radicle.** A new install and an upgraded one get the built-in agents, turned off. An instance admin turns any agent on or off with the switch on its card or its page; off, its tokens stop working. They only read, comment and propose: what they propose (prompt versions, skill versions, Docs pages, rules, estimates, cleanup plans) waits in **To approve**, and an admin can take tools away from them but not add others (`builtin_agent_tools`). Radicle never runs them: turn one on, add it to the projects it should read in **Settings → Members**, give your Claude or Codex a token from **Admin → Agents**, and your client does the work with its own model ([ADR 0056](docs/decisions/0056-agentes-que-vienen-con-radicle.md)). Each one is a folder in `backend/radicle/docket/builtin_agents/`, shaped like the exported folder: adding an agent is adding a folder. A newer prompt or skill in a later release arrives as a version to approve, never in use.

- **Rayo, the estimation agent.** It compares what each closed ticket was estimated at with what it took. Its **What it does** tab (also **Reports → Estimated vs real**) shows the areas, types, tags and milestones that take more or less than normal, the tickets that ran furthest over, and how many minutes an estimate takes with agents. While Rayo is on and in the project, every new ticket with an estimate gets its comment: `With agents: ~48 min (up to 1 h 16 min)`. When tickets like it clearly take more or less, it proposes a new estimate in **To approve**. The numbers come from your own closed tickets, or from a starting point until there are eight with a measured time, and Radicle calls no model for this ([ADR 0069](docs/decisions/0069-estimado-contra-real.md)). Move a ticket to in progress when work starts: that is the time it measures.
- **Lupa, the bug patterns agent.** Your Claude, working as Lupa, reads a project's bugs and fixes with `list_fixes`, groups them by what caused them and proposes one short rule (`save_rule`) for each cause that repeats: what to do, why, how to check it and the tickets where it happened. A rule is a Docs page of type `rule` that waits in **To approve**. Lupa's **What it does** tab shows what keeps breaking in each project and copies the approved rules for your `CLAUDE.md`; any agent reads them with `list_rules` before it changes code. Tickets with a security level never appear in `list_fixes` ([ADR 0070](docs/decisions/0070-reglas-del-equipo.md)). Say the cause when you close a bug, in the ticket or a comment: that is what Lupa reads.
- **Atlas, the docs cleanup agent.** **Review my docs**, in any space, says how many pages it has, how many stand out and about how many minutes and tokens a review takes, and copies the prompt. Your Claude, working as Atlas, looks at the facts with `scan_space` (empty, untitled, forgotten drafts, unread, alike), reads what matters and sends one plan with `propose_cleanup`: send to trash, archive, merge, move or rename, each with its reason. In **To approve** you leave ticked what you want and Radicle does it with your permissions. **Undo the plan** puts it all back, and links to a merged page lead to the one that stayed ([ADR 0077](docs/decisions/0077-atlas-propone-un-plan-de-limpieza.md)).
- **Pluma, the writing agent.** It learns from what you correct. Its page shows what people changed lately in the texts agents wrote, in tickets and Docs, and what they said when sending a page back. **Improve the writing** says how many corrections there are and about how many minutes and tokens it takes, and copies the prompt. Your Claude, working as Pluma, turns them into rules of the `clear-writing` skill, each with its test case, and sends the new version to **To approve**: which corrections it comes from, how many cases it passed before and passes now, and the change line by line. Any agent can load the skill, so nobody corrects the same thing twice ([ADR 0078](docs/decisions/0078-pluma-aprende-de-lo-que-corriges.md)).
- **Pixel, the reports agent.** It writes how a project is going, or what a closed ticket left done, with the answer first. Radicle gives it the numbers (`get_report_numbers`) and checks every number of the text before the page exists: each one needs a source, which is a count Radicle makes, a search it counts again or a ticket that says it. A wrong one, or one without a source, stops the report and says which. The page ends with a table of where each number comes from and always waits in **To approve**. Ask for it on Pixel's page, with **Document** on a closed ticket or **Write a report** in the project's Reports ([ADR 0079](docs/decisions/0079-los-reportes-solo-dicen-numeros-comprobados.md)).

#### Skills and prompts

<p align="center">
  <img src="docs/images/skills.png" alt="The skill catalog" width="49%">
  <img src="docs/images/skill-packs.png" alt="Skill packages ready to install" width="49%">
</p>

- **Skills.** A skill is a `SKILL.md` with its files: instructions an agent loads to do one kind of work. The catalog filters by state and project. The search box also takes what a skill should do, such as "review pull requests", and brings the most alike, yours or from a package you haven't installed, with the words that match marked. It uses the local search model, or only words without one ([ADR 0080](docs/decisions/0080-las-skills-se-buscan-por-lo-que-hacen.md)). A skill's page shows its instructions, files, agents, versions and last test run. **Edit** saves a draft; **Send to approval** puts it in To approve, and an instance admin approves or rejects it. A switch per agent assigns it. **New skill** starts from a template.
- **Skill packages.** **Skills › Packages** has 11 public repositories ready to install, with 212 skills: Matt Pocock, gstack, Superpowers, Ponytail and more. Each card says what it is for, its license and an example of what changes with it. Install the whole package or only the skills you choose; then turn each one on or off and click the agents that load it. Radicle downloads them from GitHub only when you install, at the commit that was reviewed with SkillSpector, and checks every file against its hash; what the review marked as high risk arrives turned off. **Look for changes** lists what is new, changed or gone, and sending it puts one version per skill in To approve: your agents keep the approved one until you decide. Over MCP: `list_skill_packs`, `install_skill_pack`, `update_skill_pack`, `uninstall_skill_pack` and `allow_skill` ([ADR 0066](docs/decisions/0066-paquetes-de-skills.md)).
- **A package from any link.** Paste the link of a public repository on GitHub, of a branch or of a folder in it. Radicle reads it at its current commit and shows its license, its picture and what each skill does, and installs nothing until you choose. If [SkillSpector](https://github.com/NVIDIA/SkillSpector) is on the computer Radicle runs on (`uv tool install --python 3.13 skillspector`), it reviews each skill too, without calling any model. With no license, an incomplete review or findings, Radicle says so and asks before installing. Over MCP: `add_skill_pack` ([ADR 0081](docs/decisions/0081-paquetes-con-un-link-de-github.md)).
- **Prompts.** The prompt lab: pick an agent and compare its proposed prompt with the one in use, then approve or reject it. **Test cases** keep an eval set per agent (an input and what a good answer does) and show each version's score, case by case.

#### Flows

<p align="center">
  <img src="docs/images/flow-editor.png" alt="The flow editor" width="49%">
  <img src="docs/images/flow-live.png" alt="A flow running, waiting for a decision" width="49%">
</p>

- **Flow editor.** Build a flow on a board, like in n8n: add steps, reviews, approvals, conditions and repeats, connect them, and write the agent, skills and instructions inside each node. The draft saves by itself and says what it is missing; publish it and try it on a ticket. Ask your own Claude for a change with the prompt the page makes, and watch it appear on the board ([ADR 0065](docs/decisions/0065-editor-de-flujos.md)).
- **Flows as a prompt, live.** **Copy as prompt** writes a flow with your ticket in it, for Claude, Codex or your agent: the steps, who does each, with which skills, and where to stop. While it works, the board turns green step by step, and what waits for you is approved or answered right there. Use a flow with another agent or other skills for one ticket only, or save it as a template for the next one ([ADR 0072](docs/decisions/0072-un-flujo-como-prompt-y-en-vivo.md)).
- **Flows that start themselves.** A flow's **Start** block says what starts it in each project: a person, a schedule, or a push, a pull request or a new issue on GitHub ([ADR 0073](docs/decisions/0073-que-arranca-un-flujo-y-cuanto-toma.md)). Radicle leaves the ticket with its first step assigned, and your Claude takes it. **Run now** says first how much time and how many tokens it may take, and **Runs** keeps what started each one, every step and what it took.
- **Flow runs.** A ticket runs a flow's published version and Radicle records each step; it never runs an agent ([ADR 0055](docs/decisions/0055-corridas-de-flujos.md)). Your Claude moves it over MCP: `start_flow`, `start_step`, `finish_step` (with the outcome when a stage has several ways out), `ask_human`, `review_step`, `get_flow_run` and `cancel_flow_run`. Finishing a stage takes the matching edge, honors `max_loops` and applies the stage's gate: automatic hands the next stage to the agent with its role (never to a person), agent waits for another agent's review, human waits in **To approve**. An agent's questions wait there too. Each ready, waiting and finished stage goes through the outbox: a notification wakes the next agent or the project's admins, and webhooks, chat and rules get `flow.step_ready`, `flow.step_waiting` and `flow.run_finished`. The ticket shows its run, read only.

### 17. Plan the work with your agents

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** What goes first, what waits and how long it takes. You validate the plan and your Claude carries it out.

**Planning.** The roadmap, a table, the milestones and the sprints of all your projects or the ones you pick. The **Projects table** has a row per project: lead, start, end, progress, state and next milestone. Save it with a name to type dates and leads, then share it with people and groups to view or edit, or with a public read-only link you can revoke, or download it as CSV or an image. Each person sees only the rows of their projects, and the link shows only projects you administer.

<p align="center"><img src="docs/images/roadmap.png" alt="The roadmap of the milestones" width="820"></p>

**Waves and load.** Each milestone shows its tickets in waves, from what blocks what: what can be done at the same time, what waits and how long each wave takes, by hand and with agents. Drag a ticket to another wave, ask your Claude to "show me the waves of V1" in the chat, or put the same view in a Docs page.

**A map of the tickets.** **Planning › Canvas** draws a milestone as a map: a column per wave, an arrow from each ticket to the one that waits for it, and how far each one got ([ADR 0074](docs/decisions/0074-el-canvas-de-tickets-y-crear-desde-un-plan.md)). Drag a ticket to another wave, click it to see its steps, or paste your plan to create all its tickets at once.

<p align="center">
  <img src="docs/images/milestone-waves.png" alt="A milestone in waves" width="49%">
  <img src="docs/images/canvas.png" alt="The map of a milestone" width="49%">
</p>

**A plan your Claude carries out.** The **Plan** tab of a milestone says what it is for, what it brings, what was decided and how it is verified, with the waves of its tickets. Ask your Claude to write it, write it yourself or use a Docs page you already have. It is a draft until a person clicks **Validate**. Then **Copy as a prompt** gives you the text for your Claude to go wave by wave, and leave for the end what only you decide. A later change waits for you, and the version you validated still counts ([ADR 0083](docs/decisions/0083-el-plan-de-un-milestone-es-una-pagina-que-validas.md)).

<p align="center"><img src="docs/images/milestone-plan.png" alt="The plan of a milestone, waiting to be validated" width="820"></p>

### 18. Branches and GitHub

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Which branches there are, which one each comes from and what is missing to merge it.

**Branches.** The **Branches** tab draws the branches with work in them: from the main one comes each wave's, and from it a row per ticket with its deliverables, merged, ready or in progress. Each branch says which one it comes from, how many commits ahead and behind it is, whether its tests pass and its stage: planning, development, review, testing or ready to merge. Bring a branch up to date with its base or open its pull request from there, always after a confirmation and only if you gave Radicle a token that can write. Ask your chat "what branches are there?" and the same picture shows up in it. Agents tell how their branches go with `report_branches`, even before the first push and without GitHub ([ADR 0084](docs/decisions/0084-las-ramas-se-leen-y-los-agentes-avisan.md)).

<p align="center"><img src="docs/images/branches.png" alt="The branches of a project with their stage" width="820"></p>

**GitHub.** Connect a repo of the project's Context in its **GitHub** tab and see its issues and pull requests next to your tickets. One whose title or branch names a ticket (`PA-7`, `feat/pa-7-card`) links itself; link the rest with a click. Open an issue from a ticket after reading what will be published, and let new issues arrive in the Inbox as drafts. The tab walks you through a token that only opens that repo and can't change your code; Radicle keeps it encrypted, never shows it again and deletes it when you disconnect. It reads GitHub every two minutes, or at once with a webhook when your Radicle has a public address. Pushes, pull requests and new issues are also events for automation rules, chats and webhooks ([ADR 0067](docs/decisions/0067-github-en-el-proyecto.md)).

<p align="center"><img src="docs/images/github.png" alt="The issues and pull requests of a repo" width="820"></p>

### 19. Views, UI components and your notebook

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** What your agent draws in the chat is also here, so you can come back to it.

**Views made for you.** Ask your Claude for what you want to see, like "my progress this week: what we closed, who did it and what is late", and it puts the view together with Radicle's own blocks: figures, bars, a line, a ranking, a table, tickets, waves or a note. Switch between week and month in the chat, add or take out blocks, and save it. It stays in **Views**, always with the day's data, and "show me my progress" brings it back. Share it with people or a whole project (each one sees it with the tickets they can see), paste it in a Docs page, or take it to another Radicle as a `.radicle` file without your data ([ADR 0075](docs/decisions/0075-vistas-a-la-medida-con-bloques-del-kit.md)).

**UI components.** The blocks your agent draws with in the chat, filled with the data of the project you choose: figures, charts, tables, waves, branches, a tree, steps and more. Each one says which tool makes it and gives you a prompt to copy, with the names of your own milestone, ticket or flow. Paste it in Orca or Claude and the block is drawn right there.

<p align="center">
  <img src="docs/images/view-week.png" alt="A view with the week" width="49%">
  <img src="docs/images/components.png" alt="The blocks an agent draws with" width="49%">
</p>

**Your notebook.** Tell your Claude what is on your plate ("note that tomorrow I review PA-4, here is the link and a screenshot") and, once you confirm, it lands in **Notebook** with its date. "Where did I leave off?" brings the day's summary into the chat. Validated entries move to **Closed**, and starting one can create its ticket. Only you see your notebook.

<p align="center"><img src="docs/images/notebook.png" alt="The notebook" width="820"></p>

### 20. Radicle in Orca

If you run your agents in [Orca](https://github.com/stablyai/orca), a plugin brings Radicle beside them: your projects, tickets, waves, branches and To approve in the right sidebar, and a board for the views you want to keep at hand, which also opens as a tab in the center.

![Radicle's tab in Orca's right sidebar and the board in the center](docs/images/orca-plugin.png)

It uses your personal token and does what you can do in Radicle, and nothing more. Find it in Orca's **Settings › Plugins**, or run `orca plugin install ego-mejia/radicle-orca`; the [guide](integrations/orca/README.md) says what each permission is for.

## ⚙️ Configuration

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** The knobs for whoever runs Radicle.

Everything is set with environment variables (see [`.env.example`](.env.example)).

| Variable | Default | What it does |
| --- | --- | --- |
| `RADICLE_SECRET_KEY` | **required** | Encrypts stored secrets (SSO, captcha) and signs links and the SSO cookie. Generate it with `openssl rand -hex 32` and never change it afterwards. |
| `RADICLE_BASE_URL` | `http://localhost:8000` | Public URL, used for cookies, MCP snippets and public form links. |
| `RADICLE_PORT` | `8000` | Host port of the app container. |
| `RADICLE_TIMEZONE` | `UTC` | Time zone for relative dates in RQL and reports. |
| `RADICLE_WORKDAYS` | `mon,tue,wed,thu,fri` | Working days for burndowns. |
| `RADICLE_STORAGE` | `local` | `local` keeps attachments in a Docker volume; `s3` uses any S3-compatible store (AWS, MinIO, R2) with `RADICLE_S3_*`. |
| `RADICLE_MAX_UPLOAD_MB` | `25` | Maximum size per file. |
| `RADICLE_IMAGE_DEFAULT_RESIZE` | `large` | Default image size: `original`, `large` (2048 px), `medium` or `small`. |
| `RADICLE_AUDIT_RETENTION_DAYS` | `730` | Days the audit log is kept. |
| `RADICLE_GITHUB_API_URL` | `https://api.github.com` | Your GitHub Enterprise API, like `https://git.example.com/api/v3`. |
| `RADICLE_SESSION_DAYS` | `14` | Session length (sliding). |
| `RADICLE_SKILLSPECTOR` | empty | Where [SkillSpector](https://github.com/NVIDIA/SkillSpector) is, to review the skills of a pasted GitHub link. Empty looks for it in the usual places. |
| `RADICLE_SMTP_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_FROM`, `_TLS` | unset, `587` | Email notifications. Without a host, notifications are in-app only. Port 465 uses implicit TLS. |
| `RADICLE_LOGIN_RATE_LIMIT_PER_MINUTE` | `10` | Sign-in attempts per IP per minute. |
| `POSTGRES_*` | `radicle` | Database credentials. Change the password in production. |

The `worker` container runs background jobs: template propagation, image variants, large bulk edits, ranking, daily snapshots and audit retention. If it is down, those jobs wait in the queue.

## 🏗️ Architecture

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** How the pieces fit: one app, one worker, one database.

<p align="center"><img src="docs/images/architecture.svg" alt="Radicle architecture" width="900"></p>

| Layer | Stack |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic 2, Procrastinate (jobs on Postgres), Authlib (OIDC) |
| Database | PostgreSQL 16 with pgvector, full-text search in English and Spanish |
| Frontend | React 18, TypeScript, TanStack Router and Query, styled-components, dnd-kit, Recharts, i18next |
| MCP | Official Python MCP SDK, Streamable HTTP at `/mcp` (Docket) and `/mcp/folio` (Folio) |
| Quality | pytest with testcontainers (real Postgres and Keycloak), mypy strict, ruff, Vitest, Playwright E2E |

Business logic lives only in the services: `backend/radicle/platform/services/` for what the apps share and `backend/radicle/docket/services/` for tickets. The REST routers and the MCP tools validate input and call those services, so the UI, the API and agents always follow the same rules.

## 🧑‍💻 Development

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Want to hack on Radicle (or on me)? Start here.

| Part | Needs | Commands |
| --- | --- | --- |
| Backend | Python 3.12, [uv](https://docs.astral.sh/uv/), Docker (for tests) | `cd backend && uv sync`, `uv run uvicorn radicle.main:app --reload`, `uv run pytest` |
| Frontend | Node 22, pnpm 9 | `cd frontend && pnpm install`, `pnpm dev` (proxies to `:8000`), `pnpm check` |
| Local database | Docker | `docker compose up -d db`, then `cd backend && uv run alembic upgrade head` |
| Mac app | Xcode command line tools, Rust, uv, Node | `desktop/scripts/build-mac.sh` (see [ADR 0048](docs/decisions/0048-app-de-mac-con-tauri-y-postgres-incluido.md)) |

```bash
# Run these before every push (GitHub Actions CI is paused for now)
cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy radicle && uv run pytest --cov
cd frontend && pnpm check && pnpm build
scripts/smoke.sh   # builds the image and runs it from scratch on port 8001
```

- Backend tests start PostgreSQL 16 with testcontainers (no SQLite). Tests marked `slow` also start Keycloak.
- If you change the API: `cd backend && uv run python ../scripts/export_openapi.py`, then `cd frontend && pnpm api:types`.
- Demo data: `cd backend && uv run python ../scripts/seed.py --tickets 400 --project PA`, then sign in as `fernando@example.com` / `radicle-demo`.
- Design documents, decisions (ADRs) and progress notes live in [`docs/`](docs/). They are written in Spanish.

## 🗺️ Roadmap and known issues

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** What's next. Ideas welcome!

Stages 1 to 4 are complete: core and MCP, configuration and daily work, planning and visibility, and the Inbox with access control. This is what comes next. Ideas and help are very welcome.

**Radicle Folio (docs)**

- [x] Phase 0: shared platform (one backend split into `platform`, `docket` and `folio`, generic authorization, suite switch, Folio's skeleton).
- [x] Phase 1: spaces and pages, the editor, publishing with versions, permissions, agent submissions with approval, RAG search and Folio's MCP.
- [x] Phase 2: real-time editing with named carets and pointers, comments anchored to the text, mentions, notifications in the app and by email, reactions, following, sharing, action items and My tasks, live docs with snapshots, moving, copying and archiving pages, owners and statuses that expire, and the For you feed.
- [x] Phase 3: templates for pages and spaces, the home editor, visual blocks (diagrams, charts, timelines, formulas and sandboxed visuals), whiteboards, databases and embeds.
- [x] Phase 4: tickets inside docs, build specs that make their tickets, links to milestones and areas, a glossary, and MCP prompts to ask, summarize, rewrite and review your docs from your own client.
- [x] Phase 5: public pages, export to PDF, Word, HTML and Markdown, import from Confluence, Notion, Word and Markdown, Slack and Teams, webhooks, automation rules, plugins, calendars with an iCal feed, analytics and Folio's audit.

**Stage 5: integrations**

- [x] Notifications in the app and by email, automation rules, outgoing webhooks, Slack and Teams, and plugins.
- [x] GitHub: issues, pull requests and branches next to the tickets.
- [ ] Watchers and subscriptions to filters, and an email to public-form senders when their item changes.
- [ ] A merged pull request moves its ticket to Done.
- [ ] Import and export (Jira, CSV, JSON).
- [ ] A native mobile app with push notifications.
- [ ] More built-in agents: duplicate detection and triage suggestions, done by your own Claude.

**Later, maybe**

- [ ] SAML single sign-on (only OpenID Connect today).
- [ ] Roles beyond admin, member and viewer.
- [ ] More languages for the UI and the public form (English and Spanish today).

**Folio: next fixes** (from the new navigation; each has its ticket)

- [ ] Dark mode: the space hero almost blends into the page, and Radi's card looks grey instead of standing out (RAD-69).
- [ ] The project filter in Specs and Architecture decisions shows the key (RAD) instead of the name (Folio) (RAD-70).
- [ ] Tell when a reference page went stale because the code it documents changed, not only when its verification expired (RAD-71).
- [ ] Save Specs and decisions views per person instead of copying a link (RAD-72).
- [ ] The next calendar event on a space's front page (RAD-73).

**Known issues and small fixes** (good first contributions)

- [ ] The main frontend bundle is over 500 kB; split it by route.
- [ ] The burndown draws zero for the days before a sprint was started when its start date is set in the past.
- [ ] The audit log shows internal IDs for some targets (security levels, SSO providers) instead of their names.
- [ ] `test_periods.py` can fail now and then when two status changes share the same timestamp.

## 🤝 Contributing

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Every contribution counts, from a typo to a feature. Come say hi!

Radicle is a community project, and contributions of every size are welcome: bug reports, docs, translations, design and code.

<p align="center"><img src="docs/images/contributing-flow.svg" alt="How a change gets in" width="900"></p>

The short version:

- **One thing per PR**, with its tests.
- **Small PRs**: under **500 changed lines** and under **100 files**. Split bigger work into steps.
- **Branches** are named `type/short-description`:

| Type | Use it for | Example |
| --- | --- | --- |
| `feat/` | Something new | `feat/csv-import` |
| `minor/` | Small changes and tweaks | `minor/board-card-spacing` |
| `fix/` | Bug fixes | `fix/burndown-backdated-sprint` |
| `refactor/` | Reordering code without changing behavior | `refactor/split-ticket-service` |
| `docs/` | Documentation only | `docs/sso-okta-guide` |

Read **[CONTRIBUTING.md](CONTRIBUTING.md)** for the full guide: setup, code rules, commit messages and how reviews work. New here? Pick something from the [known issues](#%EF%B8%8F-roadmap-and-known-issues) or open an issue to say hi.

## 📜 License

> <img src="docs/images/radi.svg" alt="Radi" width="22" align="top"> **Radi:** Free software, and it stays free.

Radicle is free software under the **[GNU Affero General Public License v3.0](LICENSE)** (AGPL-3.0-only).

In short: you can use, study, modify and share Radicle, including at your company and for commercial work. If you change it and let other people use your version, **including over a network** (for example, hosting it for your team or your customers), you must offer them the source code of your changes under the same license. That way, improvements come back to the community instead of staying in private forks.

By contributing, you agree that your contributions are licensed under the same terms.
