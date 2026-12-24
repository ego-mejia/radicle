# Radicle in Orca

Your Radicle beside your agents: projects, tickets, waves and approvals in Orca's right sidebar, and a board for the views you want to keep at hand.

[En español](README.es.md)

![The Radicle tab in the right sidebar and the board in the center of Orca](../../docs/images/orca-plugin.png)

## What it does

- **Board.** Keep waves, load, a ticket, its map or your projects. Rename them, pin them and put them in order. The board also opens as a tab in the center: drag each view wherever you want it, or open it wide.
- **Tickets.** Find them by text, project or status, and read what they wait for and what they unblock. **Copy for the chat** copies "Work on PA-9 in Radicle", ready to paste to your agent.
- **Waves.** What runs at the same time in a milestone, what waits, and how long it takes with agents.
- **To approve.** Say yes or no to prompts, skills and flow stages. The status bar shows how many are waiting.

It follows Orca's language (English or Spanish) and theme.

## Install it

You need Orca 1.4.274 or newer and a copy of this repository on your computer. Waves and load need Radicle 0.2.0 or newer.

1. In Orca, open **Settings › Plugins** and turn plugins on.
2. In a terminal, from the root of this repository:

   ```bash
   orca plugin install integrations/orca
   ```

   Orca lists what the plugin can do and prints the same command with `--approve` and a code. Run that one to accept.

3. Press Radicle's sprout in the right sidebar.
4. In Radicle, scroll to the end of the sidebar, click your name and choose **Profile**. Under **Personal tokens**, write `orca`, click **New token**, copy the **Token** box and paste it in the panel, which has these steps too. The Mac app answers at `http://127.0.0.1:47800`; for a server, write its address, with `https://`.

To update it, pull this repository and run the same command again. To remove it, use **Settings › Plugins**.

## What you are approving

Orca calls this _full access_, because the plugin runs a small program of its own: it is the only part that can talk to your Radicle. This is what it does with that access:

| Permission                  | What for                                                    |
| --------------------------- | ----------------------------------------------------------- |
| A program with your account | To call your Radicle's API, and nothing else on the network |
| Its own secrets             | To keep your token encrypted by the system                  |
| Its own data                | To keep the views on your board                             |
| Read and change workspaces  | To open the board as a tab of the project on screen         |

The token never reaches the pages: only the program has it, and it sends it only to the address it came with. The plugin sees and does what you can in Radicle, writes nothing in your terminals and sends nothing to your agents.

Orca opens a tab from a file, so the first time you open the board in a project it asks to create `radicle.radicle-board`. The file is empty. Your views live in the plugin, so you can delete the file, or add it to your `.gitignore`.

## Work on the plugin

There is no build step and there are no dependencies: Orca reads the TypeScript as it is.

```bash
scripts/orca-plugin.sh   # format, types, manifest and tests
```

`src/worker` talks to Radicle, `src/panel` is the sidebar, `src/board` is the board and `src/views` draws what both show. The decisions behind it are in [ADR 0062](../../docs/decisions/0062-plugin-de-orca.md) (in Spanish).
