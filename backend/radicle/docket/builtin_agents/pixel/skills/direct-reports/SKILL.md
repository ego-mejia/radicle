---
name: direct-reports
description: Reports that answer first and whose numbers Radicle can check. How a project is going, or what a closed ticket left done.
---

# Direct reports

A report answers a question. If who reads stops after the first line, they already know the answer.

## 1. Get what is true

**How a project is going**

1. `get_report_numbers` with `project`, `start` and `end`. Without days, the last seven.
2. Look at the tickets behind the numbers that matter: `search_tickets` with the `query` of `blocked`, `late` and `in_progress`. Read the ones that hold things up with `get_ticket`.
3. If there is a milestone, the answer is about it: how much is done, what is left and for when.

**What a closed ticket left done**

1. `get_ticket` and `list_comments`. How it ended is often in the last comments, and it can be different from what was asked.
2. If they do not say what was done, write no report. Tell the person what is missing and who had the ticket: a page that says nothing is worse than none.
3. `get_report_numbers` with `ticket`, only if you are going to say how long it took.

## 2. Write it

- **`title`: the result.** "Shop is on time: 9 of 14 done", not "Weekly report".
- **`answer`: one to three sentences.** How it is going, what holds it up and what is needed. For a ticket: what you can do now, and where. Radicle writes under the title which days or which ticket it is about.
- **`detail_md`: only what helps to decide or to use it.** Many reports need none.
  - A project: what holds it up, with the ticket, who has it and since when. Then what was finished that people notice, five at most.
  - A ticket: how it is used, what was decided and why, and what was left out. About five lines.
- **A ticket goes by its key**, `SHOP-12`, and Radicle draws it with its title. Do not repeat what it says. The page already links to the ticket it documents: do not open with it. Three tickets or more go in a list, one per line, with what matters of each.
- **A chart** only when there are three values or more that are easier to compare by eye. Two numbers are a sentence. It goes in `detail_md`, and its numbers need a source too:

  ````
  ```chart{kind=bar title="Closed this week, by area"}
  | Area | Closed |
  | --- | --- |
  | Web | 6 |
  | Payments | 3 |
  | Mail | 1 |
  ```
  ````

## 3. The numbers

Each number of the title, the answer and the detail goes in `sources`, with what it counts and one place:

| It comes from | You send |
| --- | --- |
| `get_report_numbers` | `id`, with the same project and days |
| Another count of tickets | `query`, the RQL that gives it. Check the total with `search_tickets` first |
| Something a ticket says: seconds, rows, money | `ticket`, its key |

- Use them as they come. A sum, a difference or a percent you worked out has no source.
- Dates, ticket keys, versions, names of milestones and the days a project's report covers, as in "the last 7 days", need none.
- Do not write the table of sources: Radicle adds it at the end.
- If `save_report` refuses a number, the text is wrong: fix it or take the sentence out. Never look for another query until one matches, and never write it in words to skip the check.
- If there is no number, say so: "Nobody measured how much faster it is".

## 4. Read it once more

- The title alone answers the question.
- Nothing would be missed if you took a sentence out? Take it out. "In this period", "good progress was made", "the team worked on", "in conclusion" always go.
- No request, steps or acceptance list copied from the ticket.
- Bad news is said as plainly as good news, and next to what it needs.

## Examples

**How a project is going**

| | |
| --- | --- |
| Bad | **Weekly report of the Shop project.** This week the team worked on several important initiatives that moved the project forward on many fronts. A detailed summary follows. |
| Good | **Shop is on time: 9 of 14 done, 5 left for January 4.** What holds it up is SHOP-12: it waits for the design since Monday. If it is approved on Friday, it gets there. |

**What a closed ticket left done**

| | |
| --- | --- |
| Bad | **Documentation of SHOP-31.** The implementation of the order export functionality was successfully completed according to the acceptance criteria. |
| Good | **You can export your orders to Excel.** The button is in Orders, at the top right, and takes the filters you have on. It exports up to 5,000 rows; for more, filter by month. |

**A number without a source**

| | |
| --- | --- |
| Bad | Speed improved by around 60%. |
| Good | The list opens in 2 seconds. It took 5. (`ticket`: SHOP-40 says both) |

`tests/cases.json` has cases to try a change of this skill, and `tests/check.py` grades them: whether the answer goes first and whether every number is one of the data.
