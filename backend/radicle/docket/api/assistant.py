from typing import Literal

from fastapi import APIRouter, status
from pydantic import Field

from radicle.docket.services.assistant import chat, features
from radicle.platform.api.deps import CurrentPrincipal, Db, HumanUser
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


class FeatureOut(Output):
    key: str
    title: str
    what: str = Field(description="What it is")
    how: str = Field(description="How it is used")
    seen: bool = Field(description="You finished its tour")
    tour: list[TourStepOut] = Field(description="Radi's walkthrough on the real screen")


class FeaturesOut(Output):
    items: list[FeatureOut]


@router.get("/assistant/features", response_model=FeaturesOut)
async def list_features(
    user: HumanUser, db: Db, language: Literal["en", "es"] = "en"
) -> FeaturesOut:
    """What Radicle does, for the Help page: a card per feature with its tour, and which ones
    you have seen. What needs an instance admin only shows for them."""
    found = await features.list_features(db, user, language)
    return FeaturesOut(
        items=[
            FeatureOut(
                key=f.key,
                title=f.title,
                what=f.what,
                how=f.how,
                seen=f.seen,
                tour=[TourStepOut(**step.view()) for step in f.tour],
            )
            for f in found
        ]
    )


@router.put("/assistant/features/{key}/seen", status_code=status.HTTP_204_NO_CONTENT)
async def mark_feature_seen(key: str, user: HumanUser, db: Db) -> None:
    """You finished the tour of a feature."""
    await features.mark_seen(db, user, key)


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
