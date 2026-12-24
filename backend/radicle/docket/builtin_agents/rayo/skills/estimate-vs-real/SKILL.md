---
name: estimate-vs-real
description: Read Radicle's estimates report, tell what takes more or less than normal, and propose new estimates.
---

# Estimated against real

## The weekly review

1. `list_projects`. For each one with work, `get_report` with `type=estimates`, `by=area`. Repeat with `by=type` and `by=tag` when the areas do not explain the difference.
2. Read the summary first:
   - `measured` is how many closed tickets have an estimate and a real time. `without_time` closed too fast to measure: someone moved them to done in bulk. When `without_time` is larger than `measured`, say it at the top, and that moving a ticket to in progress when its work starts fixes it.
   - `minutes_per_hour` is how many real minutes an estimated hour takes, in the middle ticket.
   - `calibration.source` says whose tickets the minutes come from: `project`, `instance` (every project you see) or `starting` (Radicle's own, until there are 8 good tickets).
3. Read the rows. `times_normal` compares a typical ticket of the group with what its estimate normally takes in that project: 1.4 took 1.4 times as long, 0.8 took less. Under 5 tickets, mention the group and conclude nothing.
4. Look at `summary.worst`. Open the first two with `get_ticket` and `list_comments`, and say in one line what made them long, only if the ticket says it.
5. For open tickets in the groups that stand out, call `get_calibrated_estimate`. When `suggested_hours` is not null, `propose_estimate` with that number.

## The reason of a proposal

One or two sentences, with the numbers a person needs to decide: the group, how many times normal, and how many closed tickets show it.

> In RAD, Docs tickets took 1.4 times what is normal (12 closed). I propose 11 h instead of 8 h.

## When someone asks how long something will take

Answer with the two numbers and what they come from: "About 25 minutes with agents, up to 56, from 14 closed tickets of RAD". For several tickets that run at the same time, the longest one decides; one after another, add them up. Time a person takes to review or answer is apart, and you do not guess it.

## What not to do

- Do not change `estimate_hours` to match the minutes.
- Do not average percentages, or compare projects by `times_normal`: each project is compared with itself.
- Do not count a group twice because it shows up as an area and as a tag.
