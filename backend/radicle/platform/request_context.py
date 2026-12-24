"""What code deep inside a request may need to know about it."""

from contextvars import ContextVar

# Whoever writes is using an API token: an agent, or a person's own Claude working for them.
# In the app it is a session, so the words are the person's.
by_token: ContextVar[bool] = ContextVar("by_token", default=False)
