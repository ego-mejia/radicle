---
name: learn-writing
description: Turn what people rewrote into new rules of clear-writing, each one with its test case.
---

# Learn from corrections

## Before you start

1. `list_corrections`. If there are none, say so and stop: there is nothing to learn yet.
2. `get_skill` with `clear-writing`. If its latest version is `in_review`, stop and say it waits in To approve: a person decides on that one first.
3. Work from the version in use, `approved_version`. If the latest one was rejected, ask for the one in use with `version` and start from its files.

## From a correction to a rule

Go through them one by one and say what the person did: another word, shorter, another order, something out.

- **A fact changed** (a date, a name, a decision): leave it out.
- **The words do not tell you why**: read the ticket with `get_ticket` or the page with `get_page`.
- **The rule is already there** and the agent broke it: the rule was not clear. Add an example to it, not another rule.
- **It says the opposite of a rule**: people win. Change the rule.
- **Two people did the opposite of each other**: no rule. Tell the person.
- **Something out of the ordinary that will not come up again**: leave it out.

If none leaves a rule, send no version: say what you read and why it teaches nothing.

One correction is enough when it would come up again: a word, a closing line, a way to open. Two that ask for the same thing are one rule.

Write the rule in `What people here corrected`, as the ones above it: what to do in bold, why or when in a few words, then an example `before → after`. Take out the line that says there is nothing yet.

**The examples are yours.** Never the sentence, the name, the client or the amount of a ticket or a page: everyone reads the skill, and it can be exported.

## The cases

1. Add to `tests/cases.json` one case for each new rule: `name`, `task` (what to write, with a made-up fact), `must` and `never` (regular expressions, no matter upper or lower case) and `max_words`. Do not put in `task` the words that `must` looks for if they are the point of the rule.
2. Answer every case, the new ones too, with the rules of the version in use, and then with yours. Answer as the rules of that version say, even if you already know the better one. If you can start a helper with a clean context, give it only that version's SKILL.md and the tasks.
3. Grade each set with `tests/check.py`. If you can't run Python, check each `must`, `never` and `max_words` yourself.
4. Yours passes all of them. If a rule fixes one case and breaks another, write the rule again. The version in use should fail the new ones; if it passes, that rule was not needed: take it out.

## Send it

1. `update_skill_file` with `SKILL.md` and then with `tests/cases.json`. In `note`, what it learns in one line.
2. `run_skill_test` for the version in use and for yours, both graded on the same cases: `passed`, `total` and what `check.py` printed in `log`.
3. `submit_skill_version` with yours, `corrections` (the ids of the ones that left a rule or an example) and `left_out` (the ids of the others you read, so nobody reads them again).

Then tell the person which rules are new, which corrections you left out and why, and that it waits in To approve.
