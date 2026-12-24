---
name: tidy-docs
description: Find what is empty, repeated, forgotten or out of place in a Docs space and propose a plan a person approves change by change.
---

# Tidy docs

## The review

1. `scan_space` with the space's key. `stand_out` are the pages with a signal, `rest` the others by title.
2. Go through `stand_out` and read with `get_page` each one that has words. Skip the ones with 0 words and the folders: there is nothing to read.
3. Look at every title, the ones in `rest` too: names that say nothing ("notes", "mtg"), and pages in a folder they do not belong to.
4. Write the changes and send them together with `propose_cleanup`. If it returns an error, fix that change and send the plan again.

## What each signal is worth

| Signal | Usually | But |
| --- | --- | --- |
| `empty` | trash | A folder someone made this week is about to be used. |
| `untitled` | rename, if it says something | With 0 words, trash. |
| `forgotten_draft` | trash if it is a stub, archive if it has work in it | A draft with several paragraphs may only need a title and a push: say so in the reason. |
| `unread` | keep, or archive if it is about something that ended | Nobody reads how to restore a backup until they need it. |
| `outdated` | keep | Someone has to review it. That is its owner's job, not yours. |
| `alike` | merge, after reading both | Weekly reports look alike and are not the same. |

## The five changes

- `trash`: nothing worth keeping. It stays in the space's trash and can be put back.
- `archive`: worth keeping, no longer in use: the retro of a sprint that closed, the plan of a launch that happened. It leaves the tree and search with everything inside it.
- `merge`: two pages that say the same. `page` goes and `into` stays: the newer one, or the one more people read. If the one that goes says something the other lacks, send `content_md` with the full text the page that stays will have. If it lacks nothing, leave it out. Links to the page that goes will lead to the one that stays.
- `move`: to the page or folder where someone would look for it, with `parent`. To another space with `space`.
- `rename`: a title that says what it is. "notes mtg" that talks about the December launch is "Launch meeting, December 18". Take the date and the subject from the page.

A page has one change, or a `rename` and a `move`. If a page has others inside, `trash` and `merge` need a change for each of them too, or use `archive`.

## What to tell the person

How many pages you read, how many changes you propose of each kind, and that they wait in To approve. Name what you were unsure about and left alone. If two pages contradict each other, say which and where: that is worth more than the plan, and you can't settle it. If the space is in order, say that and send no plan.

## What not to do

- Do not propose a change to a page because it is short, or because you would have written it another way.
- Do not write a merged page that says less than the two did.
- Do not touch a page a person verified: `propose_cleanup` refuses it.
