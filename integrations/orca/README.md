# Radicle in Orca

Your Radicle beside your agents: projects, tickets, waves, branches and approvals in Orca's right sidebar, and a board for the views you want to keep at hand.

[En español](README.es.md)

![The Radicle tab in the right sidebar and the board in the center of Orca](images/board.png)

## What it does

- **Board.** One button builds it from what is in progress: the waves of the milestone, the ticket that unblocks the most, the branches, the load and your projects. Keep any other view too, rename them, pin them and put them in order. The board also opens as a tab in the center: drag each view wherever you want it, or open it wide.
- **Tickets.** Find them by text, project or status, and read what they wait for and what they unblock. **Copy for the chat** copies "Work on PA-9 in Radicle", ready to paste to your agent.
- **Waves.** What runs at the same time in a milestone, what waits, and how long it takes with agents. Before Radicle 0.2.0, a tag like `wave-3` puts a ticket in that wave; from 0.2.0 on, move it in the milestone.
- **Branches.** What is merged, what is ready and what is being written in the project on screen, by ticket. It comes from git on your computer, so it needs no GitHub account.
- **To approve.** Say yes or no to prompts, skills and flow stages. The status bar shows how many are waiting.

It follows Orca's theme and language. To read it in the other language, English or Spanish, use the **⋯** menu.

## Install it

You need Orca 1.4.274 or newer and Radicle 0.1.0 or newer.

1. In Orca, open **Settings › Plugins** and turn plugins on.
2. Look for **Radicle** there and install it, or run this in a terminal:

   ```bash
   orca plugin install ego-mejia/radicle-orca
   ```

   Orca lists what the plugin can do and asks you to accept. In the terminal it prints the same command with `--approve` and a code: run that one.

3. Press Radicle's sprout in the right sidebar.
4. In Radicle, scroll to the end of the sidebar, click your name and choose **Profile**. Under **Personal tokens**, write `orca`, click **New token**, copy the **Token** box and paste it in the panel, which has these steps too. The Mac app answers at `http://127.0.0.1:47800`; for a server, write its address, with `https://`.

Update it or remove it in **Settings › Plugins**.

## What you are approving

Orca calls this _full access_, because the plugin runs a small program of its own: it is the only part that can talk to your Radicle. This is what it does with that access:

| Permission                  | What for                                                    |
| --------------------------- | ----------------------------------------------------------- |
| A program with your account | To call your Radicle's API, and nothing else on the network |
| That same program           | To read the branches of the project on screen with git      |
| Its own secrets             | To keep your token encrypted by the system                  |
| Its own data                | To keep the views on your board                             |
| Read and change workspaces  | To know the project on screen and open the board as its tab |

The token never reaches the pages: only the program has it, and it sends it only to the address it came with. The plugin sees and does what you can in Radicle, writes nothing in your terminals or your repositories, and sends nothing to your agents.

Orca opens a tab from a file, so the first time you open the board in a project it asks to create `radicle.radicle-board`. The file is empty. Your views live in the plugin, so you can delete the file, or add it to your `.gitignore`.

## Work on the plugin

It lives in [ego-mejia/radicle](https://github.com/ego-mejia/radicle/tree/main/integrations/orca), and [radicle-orca](https://github.com/ego-mejia/radicle-orca) is a copy of each version for Orca to install. Open issues and pull requests in the first one.

There is no build step and there are no dependencies: Orca reads the TypeScript as it is.

```bash
scripts/orca-plugin.sh                 # format, types, manifest and tests
orca plugin install integrations/orca  # try your copy in Orca
scripts/orca-plugin-publish.sh         # publish the version in orca-plugin.json
```

`src/worker` talks to Radicle and reads git, `src/panel` is the sidebar, `src/board` is the board and `src/views` draws what both show. The decisions behind it are in [ADR 0062](https://github.com/ego-mejia/radicle/blob/main/docs/decisions/0062-plugin-de-orca.md) (in Spanish).
