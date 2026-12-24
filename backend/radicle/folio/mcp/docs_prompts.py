"""What Docs' AI used to do, as MCP prompts (RAD-213, ADR 0057): Radicle calls no model,
so your own client asks the docs, summarizes, rewrites and reviews a page with Folio's
tools. Nothing is published without the usual approval. Tool names go in backticks: a test
checks they exist."""

from typing import Annotated, Literal

from mcp.server.mcpserver import MCPServer
from pydantic import Field

PageArg = Annotated[str, Field(description="The page's id (uuid), from search_docs")]
Mode = Literal["clearer", "shorter", "formal", "translate"]

_READ_DRAFT = """1. Read the page with `get_page` and draft=true, so you start from its latest draft
   (unpublished changes included). If that fails because you can't edit the page, read it
   with `get_page` alone and only show your result in the chat."""

_SAVE = """## Save it only if the user agrees

1. Show the result in the chat first. Nothing changes in the page until the user says so.
2. If they agree, call `update_draft` with the whole new content_md: it replaces the draft,
   it doesn't merge. Keep everything you didn't mean to change, including directives like
   `:ticket[KEY]`, Mermaid blocks and images.
3. Tell them the published page stays the same until the draft is published; offer
   `submit_for_publication` with a change note that says what you changed and why."""


def ask_your_docs(question: str, space: str) -> str:
    where = f' in the space "{space}"' if space else ""
    filter_ = f' and space "{space}"' if space else ""
    return f"""Answer this question only from the docs the user can read in Radicle Docs{where}:

<question>
{question}
</question>

## Find the sections

1. Call `search_docs` with the question{filter_}. Try again
   with other words (synonyms, the other language: English or Spanish) if the top results
   don't fit.
2. Read the 2 to 4 best pages with `get_page`. Search results point at the section that
   matched; read the whole section, not only the snippet.

## Answer

1. Use only what the pages say, never outside knowledge, even if you know the answer.
2. Cite every claim with a number like [1] and list the sources at the end: page title,
   section and the link `search_docs` returned for it.
3. If a page says it is outdated, or its content contradicts a newer page, say so.
4. If the docs don't answer it, say so plainly and suggest who to ask: the owner in the
   closest page's metadata, else a Docs admin. Don't guess.
5. Answer in the language of the question, briefly, in Markdown.
6. If the answer was hard to find, offer to write it down as a doc with `create_page`, which
   then waits for approval with `submit_for_publication`."""


def summarize_page(page: str) -> str:
    return f"""Summarize the Radicle Docs page {page}.

## Read it

{_READ_DRAFT}

## Write the summary

1. 3 to 6 short bullet points in Markdown, in the language of the page.
2. Use only what the page says; never add facts. Keep names, numbers and ticket keys as
   they are.
3. If the user wants it in the page, put it at the top under a "Summary" heading (or
   "Resumen" for a page in Spanish).

{_SAVE}"""


INSTRUCTIONS: dict[Mode, str] = {
    "clearer": "clearer and easier to read, keeping its meaning and language",
    "shorter": "shorter, keeping every important point and its language",
    "formal": "in a more formal, professional tone, keeping its meaning and language",
    "translate": "translated to {language}, keeping the Markdown formatting",
}


def rewrite_page(page: str, mode: Mode, language: str, section: str) -> str:
    how = INSTRUCTIONS[mode].format(language=language or "the language the user asks for")
    what = f'the section "{section}" of the page' if section else "the page"
    scope = (
        f'the section "{section}": its heading and everything up to the next heading of the '
        "same level. The rest stays exactly as it is."
        if section
        else "the text, never the facts."
    )
    return f"""Rewrite {what} {page} in Radicle Docs, so it reads {how}.

## Read it

{_READ_DRAFT}

## Rewrite

1. Change only {scope}
2. Keep the Markdown structure: headings, lists, tables, links, code and directives.
3. Never add facts the page doesn't have. If something is unclear, ask instead of guessing.

{_SAVE}"""


def review_before_publishing(page: str) -> str:
    return f"""Review the draft of the Radicle Docs page {page} before it is published.

## Read it

1. Read the draft with `get_page` and draft=true.
2. Call `get_metadata_schema`: publishing needs every required field (description,
   document type, owner, audiences, language) with valid values.
3. Find 2 or 3 similar docs with `search_docs` (the page's title or topic) and read their
   metadata with `get_page`, to reuse their labels and document type, and to spot a doc
   that already covers the same thing.

## Review

1. Metadata: a description of 1 to 3 sentences (40 to 400 characters) in the page's
   language; 1 to 5 lowercase labels (letters, digits, - or _), preferring labels in use;
   a document type that is one of the schema's keys. Fill only what is empty or wrong.
2. Content: say what reads unclear, what is missing for its document type (for example the
   steps of a how-to), broken links or headings, and anything that contradicts another doc.
3. List your findings and proposed metadata in the chat. Change nothing yet.

## Save and send

1. If the user agrees, call `update_draft` with the whole metadata (it replaces it, it
   doesn't merge) and, if they accepted content changes, the whole content_md.
2. Call `submit_for_publication` with a change note. If it lists missing fields, fix them
   and try again. Agents' pages wait for a Docs admin's approval: tell the user and check
   `list_my_submissions` later."""


def build_glossary(space: str) -> str:
    where = f' AND space = "{space}"' if space else ""
    of = f' of the space "{space}"' if space else ""
    return f"""Build the Radicle Docs glossary from the Verified docs{of}.

## Read the docs

1. Call `query_docs` with `status = verified{where} ORDER BY updated DESC` and limit 20.
2. Read each one with `get_page`.

## Pick the terms

1. Only the organization's own words: products, internal names, acronyms, its jargon.
   Skip common words and general technology everyone knows.
2. For each: the term as the docs write it, its other names (aliases), a definition of one
   or two sentences in the language of the docs, taken from what they say, and the id of
   the page it comes from as source.
3. At most 15 terms, the most useful first.

## Suggest them

1. Call `suggest_glossary_terms` with the terms. Terms already in the glossary are skipped:
   tell the user which ones.
2. Tell the user the new terms wait for a Docs admin's approval in Docs, Admin, Glossary;
   readers only see approved terms."""


def register(server: MCPServer) -> None:
    @server.prompt(
        name="ask_your_docs",
        title="Ask your docs",
        description="An answer written only from the docs you can read, each claim cited",
    )
    def ask_your_docs_prompt(
        question: Annotated[str, Field(description="e.g. how do I connect an agent?")],
        space: Annotated[str, Field(description="Only docs in this space, e.g. eng")] = "",
    ) -> str:
        return ask_your_docs(question, space)

    @server.prompt(
        name="summarize_page",
        title="Summarize a page",
        description="3 to 6 bullets from a page; added to its draft only if you agree",
    )
    def summarize_page_prompt(page: PageArg) -> str:
        return summarize_page(page)

    @server.prompt(
        name="rewrite_page",
        title="Rewrite a page",
        description="A page or one section clearer, shorter, more formal or translated",
    )
    def rewrite_page_prompt(
        page: PageArg,
        mode: Annotated[Mode, Field(description="clearer, shorter, formal or translate")],
        language: Annotated[str, Field(description="Only for translate, e.g. English")] = "",
        section: Annotated[str, Field(description="A heading; empty rewrites the page")] = "",
    ) -> str:
        return rewrite_page(page, mode, language, section)

    @server.prompt(
        name="review_before_publishing",
        title="Review before publishing",
        description="Check a draft's metadata and content, then send it for publication",
    )
    def review_prompt(page: PageArg) -> str:
        return review_before_publishing(page)

    @server.prompt(
        name="build_glossary",
        title="Build the glossary",
        description="Terms and definitions from the Verified docs, suggested for approval",
    )
    def build_glossary_prompt(
        space: Annotated[str, Field(description="Only this space; empty for all")] = "",
    ) -> str:
        return build_glossary(space)
