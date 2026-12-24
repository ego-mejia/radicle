from typing import Literal

from fastapi import APIRouter
from pydantic import Field

from radicle.docket.services.assistant import chat
from radicle.platform.api.deps import CurrentPrincipal
from radicle.platform.api.ratelimit import SlidingWindowLimiter
from radicle.platform.api.schemas import Input, Output
from radicle.platform.errors import ValidationFailed

router = APIRouter(tags=["assistant"])
chat_limiter = SlidingWindowLimiter()
CHATS_PER_MINUTE = 20


class ChatMessage(Input):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatIn(Input):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    language: Literal["en", "es"] = "en"


class TourStepOut(Output):
    target: str = Field(description="data-tour id of the element in the web app")
    action: Literal["point", "click"]
    page: str | None = Field(description="Route it lives on; {project} is the current one")
    text: str


class ChatOut(Output):
    answer: str = Field(description="Markdown")
    sources: list[str] = Field(description="Guide sections it is based on")
    tour: list[TourStepOut] = Field(default_factory=list, description="On-screen walkthrough")


@router.post("/assistant/chat", response_model=ChatOut)
async def assistant_chat(body: ChatIn, principal: CurrentPrincipal) -> ChatOut:
    """Ask Radi how to use Radicle. Answers come from the usage guide."""
    if body.messages[-1].role != "user":
        raise ValidationFailed(
            "The last message must be the user's question.",
            errors=[{"field": "messages", "message": "last must be user"}],
        )
    chat_limiter.hit(f"assistant:{principal.user.id}", CHATS_PER_MINUTE)
    reply = chat.answer(body.messages[-1].content, body.language)
    return ChatOut(
        answer=reply.answer,
        sources=reply.sources,
        tour=[TourStepOut(**step.view()) for step in reply.tour],
    )
