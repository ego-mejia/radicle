## Getting started
Radicle is a ticket tracker for people and AI agents. The left menu has Projects, My tickets, Dashboards and, for admins, Admin. Press `?` to see every keyboard shortcut and `⌘K` (or Ctrl+K) to open the command palette.

## Create a project {#create-project}
Go to **Projects** and click **Create project**. Give it a name and a short key of 2 to 10 uppercase letters or digits, like PAY: every ticket gets it as a prefix (PAY-12) and it cannot change later. Pick a template: **Linked** keeps receiving the template's changes, **Independent** copies it once. Then add **Areas** and **Milestones** in the project's **Settings**. Only instance admins create projects.

## Edit a project
On **Projects**, hover a card and click the pencil to change its name or description. The key never changes. Project admins and instance admins can edit.

## Archive a project {#archive-project}
Radicle does not delete projects, so their tickets and history are never lost. To retire one, a project admin opens its **Settings → General** and clicks **Archive**: the project stays visible but becomes read-only. **Unarchive** in the same place brings it back.

## Areas and milestones {#milestones}
**Areas** split a project by part of the product, like Backend or Mobile; every task and bug belongs to one. **Milestones** are goals with an optional target date, like a release, and are open or closed. Tickets point to a milestone; **Timeline**, **Reports → Milestone progress** and dashboards show how far along each one is. Manage them in the project's **Settings → Areas** and **Settings → Milestones**.

## The plan of a milestone {#milestone-plan}
Open a milestone in **Milestones** and go to its **Plan** tab: what it is for, what it brings, what was decided and how it is verified, with the waves of its tickets. Write what you want to achieve and paste the prompt in your Claude, choose **Write it myself** or use a Docs page that already exists. It is a draft until you click **Validate**; only a person does that, here or in **To approve**. Then **Copy as a prompt** gives you the text for your Claude to carry it out wave by wave. Radicle runs nothing. If the plan changes, you see only what changes, and the validated version counts until you validate the new one.

## Add people to a project {#add-people}
Open the project's **Settings → Members**. Use the search box to find people, agents or groups, pick a role and click **Add**. Roles: **Viewer** reads and votes, **Member** works tickets, **Admin** also manages members, settings and permissions. Change someone's role with the dropdown on their row, or remove them with the ×. New people are created by an instance admin in **Admin → People**.

## Groups
In **Admin → Groups** create a group (for example legal-team) and add people. Then add the group to a project in **Settings → Members** with a role: everyone in it gets access, also people who join later. When someone has several roles, the highest one wins.

## Create a ticket {#create-ticket}
Press `c` or click **Create ticket**. Types: **Task** (work to do), **Bug** (something broken) and **Draft** (an idea not decided yet, it goes to the Inbox). Tasks and bugs need an area. The description is markdown; lines like `- [ ] step` become a checklist.

## Work on a ticket
Open a ticket to change its status with the status button, assign it, set priority, area, milestone, dates and estimate, add tags, collaborators and a parent ticket. Below you find attachments, subtickets, links (blocks, relates to, duplicates), comments with @mentions and the history. **Log time** records hours worked. The ⋯ menu clones, moves to another project or deletes the ticket.

## Statuses and workflows
Each ticket type has its own workflow. Tasks go To Do → In Progress → In Review → Done; bugs go Reported → In Progress → QA Verified → Done. From In Review (or QA Verified) you can go back to the start. Some moves ask for a resolution, a comment or a finished checklist. Admins edit workflows in **Settings → Workflows**.

## Board {#board}
**Board** shows tickets as cards in columns: To Do, In Progress, In Review and Done. Drag a card to another column to change its status, or up and down to reorder; it lands where you drop it. If a move needs more information, a dialog asks for it. Quick filters (My tickets, Only bugs, #backlog, Blocked) and the filter bar narrow the board.

## Swimlanes {#swimlanes}
Split the board in rows with the swimlanes selector: by area, assignee, priority, milestone, parent or type. Click a row header to hide or show it, or use **Collapse all**. Radicle remembers which rows you hid.

## Configure a board
Admins click **Configure** on the board. The source is an RQL query, so a board can cover one area or several projects. Columns hold statuses by category or by name; a status named in a column goes there even if another column covers its category. Set WIP limits (soft turns the column red, hard blocks), card fields and quick filters. **New board** creates another one; a board of kind Scrum adds sprints.

## List and filters {#list-filters}
**List** shows tickets in a table. Click **Filter** above the table to filter by type, status, priority, assignee, area or milestone; each filter shows as a chip you can remove. **Group by** splits the rows in groups you can fold. Tickets with subtickets have an arrow to open their tasks and bugs. **Saved filters** keeps queries you reuse.

## Search with RQL
RQL is the query language of the search bar, List, boards and filters. Examples: `type = bug AND priority >= high`, `assignee = currentUser() AND category != done`, `text ~ "checkout" AND updated >= -7d`, `sprint = active`. Combine with AND, OR, NOT and parentheses, sort with ORDER BY. Mistakes are underlined with what was expected.

## Sprints and backlog
Create a Scrum board, then open **Backlog**. Click **New sprint**, set a goal, dates and capacity, and drag tickets in. **Start sprint** fixes the commitment; **Complete sprint** sends unfinished tickets back to the backlog or the next sprint and saves the sprint report.

## Timeline
**Timeline** draws tickets over time by milestone or area. Drag a bar to move its dates or an edge to change one. A ticket with only a due date shows a faded bar from its creation day. Drag tickets from **Without dates** onto the chart to give them dates. Impossible dependencies turn red.

## Reports
**Reports** has burndown, burnup, velocity, cumulative flow, control chart, sprint report, created vs resolved, distribution, milestone progress and time. Each one has a data table and **Export CSV**.

## Dashboards
**Dashboards** group widgets you arrange by dragging: counts, distributions, milestone progress, burndown, blocked tickets, filter results and notes. Share a dashboard with yourself, a project or everyone; each person sees only the tickets they may see. Every project has a **Summary** dashboard.

## Inbox and public form
The **Inbox** collects Drafts: ideas from the team, agents and people without an account. Turn on the public form in **Settings → Inbox** and share `/b/<slug>`. Score each item with Impact and Effort, look at the **Matrix**, then **Approve and convert** it into a task or bug, **Mark duplicate** or **Discard** with a note. The sender follows it with a tracking code.

## Permissions
In **Settings → Permissions** admins switch each permission on or off for members and viewers: creating, editing, moving and deleting tickets, comments, attachments, time, votes, links and more. Buttons disappear for people without the permission, and the API and agents follow the same rule.

## Restricted tickets
In **Settings → Levels** create a security level (like Legal confidential) and choose the groups or people who may see it. Put a ticket in that level from the lock button on the ticket; nobody else will find it anywhere.

## Accounts for other people {#accounts}
In **Admin → People** click **New account** and type their name, user and email. Radicle gives you a message with a link to send them: they open it, make their password and enter. The link works once, for 7 days. If they lose it or forget their password, **New link** makes another. Then add them to a project in **Settings → Members**. In the Mac app, for them to enter from another computer turn on **Let people in from the local network** right there: it comes turned off, and it is best off on public networks.

## Single sign-on
In **Admin → SSO** add an OpenID Connect provider (Google, Microsoft, Okta, Keycloak...) with its issuer, client ID and secret. Allowed domains create accounts automatically and group mapping keeps groups in sync. **Admin → Settings** can turn password sign-in off; the first admin can always still sign in with a password.

## Audit log
**Admin → Audit log** lists administrative changes: who, when, from which IP and what changed. Filter by person, action, project and dates, and export to CSV. Project admins see their projects' entries in **Settings → Audit log**. Nobody can edit or delete it.

## AI agents and MCP {#agents}
Agents are users for AI tools. In **Admin → People** click **New account** and choose **Agent (LLM or worker)**, or use **Admin → Agents**. Copy the token: it is shown only once. Add the agent to a project in **Settings → Members**, then connect your MCP client to `/mcp` with the header `Authorization: Bearer <token>`. With Claude Code: `claude mcp add --transport http radicle <url>/mcp --header "Authorization: Bearer <token>"`.

## Agent MCP permissions
Each agent can be limited to some MCP tools. Use **MCP permissions** on the agent in Admin → People or Agents: keep **All tools**, choose **Read only**, or tick tools one by one. Tools that are off disappear for that agent. Project permissions still apply.

## Keyboard shortcuts
`?` shows all shortcuts. `c` creates a ticket, `/` searches, `⌘K` opens the palette, `g p` goes to projects, `g m` to my tickets, `j` and `k` move through lists and boards. On a ticket: `e` edit title, `a` assign to me, `m` move, `l` tags, `p` priority. You can turn shortcuts off in your profile.

## Profile, language and theme
Click your name at the bottom left to open your profile: change your name, password, language (English or Spanish) and personal API tokens. The moon button at the top switches light and dark mode.

## Notebook {#notebook}
**Notebook**, in the left menu, is your own page of pending things: nobody else sees it. Write a line and press Enter; it picks up dates (like tomorrow), tickets (like PA-4), links and #tags. What you check goes to **Closed**, and you can bring it back. Your Claude can also save what you tell it is pending, and answers "where was I?" with the day's summary.

## Planning {#planning}
**Planning** puts the milestones of all your projects together. Choose one, some or all of them at the top. **Roadmap** shows the dates, the table compares progress and state, and **Canvas** shows what blocks what in a milestone, with the steps to solve each ticket. Save what you see as a view and share it with people, groups or a read-only link.

## To approve {#approvals}
**To approve** is where everything your agents propose arrives: prompts, skills, Docs pages, plans to tidy a space, estimates and steps of a flow. Read what changes, line by line, and approve it or ask for something else. Nothing changes until a person says yes. Use `j` and `k` to move and `a` to approve.

## The agents that come with Radicle {#builtin-agents}
Radicle brings its own agents, like Lupa, who looks for patterns in bugs, Rayo, who corrects estimates, Atlas, who tidies your docs, Pluma, who learns to write from what you correct, and Pixel, who writes reports with numbers Radicle checked. They arrive turned off: open one in **Agents** and turn it on. Radicle runs no model: your Claude reads the agent's instructions and skills over MCP and works as that agent. Its proposals wait in **To approve**.

## Skills {#skills}
A skill says how something is done well, in a `SKILL.md` with its files. **Skills** lists yours, with their versions and the agents that use them. In **Packs** you install skills from public repositories, all of them or the ones you choose. If the one you want isn't there, paste its GitHub link: you see what it has, its license and its review before installing. Every new version waits for approval. If you don't know what the one you need is called, write what it should do in the search box: the most alike come up, also the ones you haven't installed. To choose what one agent loads, open it in **Agents**, go to its **Skills** tab and click the cards.

## Flows {#flows}
A flow is the steps a ticket follows: who does each one, what they hand in and who approves it. In **Flows** describe it for your Claude, start from a template or draw it yourself. Then **Copy as prompt** and paste it in your chat: the blocks turn green as the work moves. The **Start** block says whether it starts by hand, on a schedule or with GitHub.

## UI components {#ui-kit}
**UI components** shows what your agent can draw in the chat, with the data of your project: figures, charts, tables, waves and more. Copy the prompt of a block and paste it in Orca or Claude.

## Views made for you {#views}
**Views** are reports made of blocks, always with today's data. Tell your Claude what you want to see, or put one together with **New view**. You can share it, put it in a Docs page or take it to another Radicle.

## Docs {#docs}
**Docs** holds the guides, specs and decisions of each project, in spaces. Go into a space to read, or click **Write**. Press `/` in the editor to add diagrams, tables, charts and more. Search finds pages by what they mean, and visuals by what they show. **Review my docs**, in a space, gives you the prompt for your Claude to find empty, repeated and forgotten pages; its plan waits in **To approve**. A deleted page goes to the trash of its space, in **Manage**, and can be restored.

## GitHub {#github}
Add the repository in the project's **Context** tab, then connect it in **GitHub** with a token that can only read and write issues. Its issues and PRs show up next to the tickets, and they are linked by themselves when the title or the branch names a ticket.

**Branches** shows the ones with work in them: which one each comes from, its ticket, its stage and how far it is from its base. Click a row to see its last commits, update it from its base or open its pull request; those two need a token that can also write, which you choose when you create it. **Ask your agent** gives you what to paste so your Claude tells how its branches go, even before it pushes them.

## Connect your Claude {#connect}
Your chat uses Radicle over MCP, with your permissions. Create a personal token in **Radi and MCP**, at the bottom of the left menu; it is shown once. Then follow the steps for Orca, Claude Desktop or Claude Code in **UI components**. After that ask it things like "what is pending?".

## Radi, the assistant {#radi}
Radi is the green ball at the bottom right. Click it to ask how to use Radicle. Radi answers from this guide and, when there is a tour, **Show me** walks you through the screen. **Help**, at the bottom of the left menu, has a card per feature with its tour. There you can also ask your Claude for a tour of anything you want, and share it. For questions about your own docs and tickets, connect Claude or another MCP client: it reads them with your permissions.
