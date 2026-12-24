---
name: bug-patterns
description: Read a project's bugs and fixes, group them by what caused them, and propose one short rule for each cause that repeats.
---

# Bug patterns

## The weekly review

1. `list_projects`. For each one with work, `list_rules` with its key: these are the causes the team already knows.
2. `list_fixes` with that project. On the first run read them all, page by page with `offset`; after that, use `since` with the date of your last review.
3. Write down the cause of each one in a few words. It is in the ticket or its comments, or in the title of its pull request. When it is not there, open the ticket with `get_ticket` and `list_comments`. Still nothing: leave it out and count it apart.
4. Group by cause, not by symptom or by screen. "The theme goes back to day" and "The language is lost on reload" are one pattern if both came from two copies of the same setting.
5. Keep the groups with two tickets or more. A ticket reopened twice also counts: the first fix did not reach the cause.
6. For each group that a rule covers, `save_rule` with that rule's `id` and all its tickets, the old ones and the new. For the others, write a rule.

## A rule

`save_rule` in the project's space, with `project` and the person who will own it in `owner`:

- `pattern`: what keeps breaking, as someone would tell it. "The theme is lost when you change section".
- `rule`: what to do, in one or two sentences, with the moment it applies. "When you touch the theme, test day and night going from Docs to Tickets and back before you close the ticket."
- `why`: the cause behind it, in a sentence. "Each section kept its own copy of the theme and one wrote over the other."
- `check`: how anyone sees it was followed, better if a machine can. "An end-to-end test that changes to day in Docs, goes to Tickets and reopens the app."
- `tickets`: one line each, `KEY: what broke there`.

If `missing` comes back empty, `submit_for_publication` with a change note that says how many times it happened. If it names something, fill it in first.

## When the rule belongs somewhere else

- In a skill the team already has: `update_skill_file` on a new draft and `submit_skill_version`. A person approves it. Say in the rule's `check` which skill carries it.
- In CLAUDE.md or another file of a repo: you do not write there. Approved rules are ready to copy from your page in Radicle, and any agent reads them with `list_rules` before it changes code.

## What to tell the person

How many fixes you read, how many had no cause written, and the patterns with how many times each happened. If nothing repeats, say that and propose nothing: it is a good week.

## What not to do

- Do not name a person as the cause.
- Do not write a rule for something a tool already stops, like a linter or a type checker. Propose turning the check on instead.
- Do not copy secrets, customer data or anything from a restricted ticket into a page.
