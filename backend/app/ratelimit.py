"""Limits how fast one network or one account can call the API, so a script can't flood it.

Two layers, both counted in memory (the API runs as one process in one container, so a restart
or a deploy simply starts the counts again):
- by network (the visitor's address that Cloudflare passes on): a whole school shares one
  address, so this is only a high ceiling against floods, not a limit on any one person;
- by account, on changes only (POST / PUT / PATCH / DELETE): counted once the caller's token has
  been verified (deps.get_current_user), so nobody can spend someone else's allowance with a
  made-up token.

Each limit is a bucket: it holds up to `burst` requests and refills at `per_minute`. A burst of
clicks goes through; keeping it up for long does not.
"""

import math
import threading
import time
from dataclasses import dataclass

from fastapi import HTTPException, Request, status

RATE_LIMITED = "rate_limited"  # the frontend shows it as 「操作太频繁」 (api/client.ts)


@dataclass(frozen=True)
class Limit:
    burst: float
    per_minute: float


# A school's students all come from one address: keep these well above what a busy lunch break
# needs (a page load is a handful of requests).
NETWORK_ALL = Limit(burst=600, per_minute=1200)
NETWORK_CHANGES = Limit(burst=120, per_minute=120)
# One person: thirty likes in a row are fine, a thousand posts an hour are not.
ACCOUNT_CHANGES = [Limit(burst=30, per_minute=30), Limit(burst=300, per_minute=5)]

_CHANGES = {"POST", "PUT", "PATCH", "DELETE"}
# Asks rather than changes, though sent as POST: the booking form asks on every edit.
_ASKS = {"/booking/check"}
# Not counted: the Worker's own calls (/internal is closed to the public in src/index.ts) and the
# health check.
_UNCOUNTED_PREFIXES = ("/internal/", "/health")

_MAX_KEYS = 20000


class _Buckets:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state: dict[tuple, tuple[float, float]] = {}  # key -> (tokens left, when)

    def take(self, key: tuple, limit: Limit) -> float:
        """Spend one request; 0 if allowed, else the seconds until one is free again."""
        now = time.monotonic()
        rate = limit.per_minute / 60
        with self._lock:
            tokens, when = self._state.get(key, (limit.burst, now))
            tokens = min(limit.burst, tokens + (now - when) * rate)
            if tokens < 1:
                self._state[key] = (tokens, now)
                return (1 - tokens) / rate
            if len(self._state) >= _MAX_KEYS:
                self._forget_idle(now)
            self._state[key] = (tokens - 1, now)
            return 0

    def _forget_idle(self, now: float) -> None:
        # Keys idle for an hour have long since refilled; dropping them changes nothing.
        stale = [k for k, (_, when) in self._state.items() if now - when > 3600]
        for k in stale:
            del self._state[k]
        if len(self._state) >= _MAX_KEYS:
            self._state.clear()

    def reset(self) -> None:
        with self._lock:
            self._state.clear()


buckets = _Buckets()


def is_change(method: str, path: str) -> bool:
    return method.upper() in _CHANGES and path not in _ASKS


def client_ip(headers: dict[str, str], fallback: str | None) -> str | None:
    # Cloudflare passes the visitor's address through the Worker to the container.
    return headers.get("cf-connecting-ip") or fallback


def _too_many(wait: float) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=RATE_LIMITED,
        headers={"Retry-After": str(max(1, math.ceil(wait)))},
    )


def check_account(request: Request, user_id: str) -> None:
    """Count a verified caller's change against their account; 429 when they're going too fast."""
    if not is_change(request.method, request.url.path):
        return
    for i, limit in enumerate(ACCOUNT_CHANGES):
        wait = buckets.take(("account", i, user_id), limit)
        if wait:
            raise _too_many(wait)


class NetworkLimitMiddleware:
    """Counts every request by the visitor's network address, before anything else runs."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http" or scope["method"] == "OPTIONS":
            await self.app(scope, receive, send)
            return
        path = scope.get("path", "")
        if path.startswith(_UNCOUNTED_PREFIXES):
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope["headers"]}
        client = scope.get("client")
        ip = client_ip(headers, client[0] if client else None)
        if ip:
            wait = buckets.take(("network", ip), NETWORK_ALL)
            if not wait and is_change(scope["method"], path):
                wait = buckets.take(("network-changes", ip), NETWORK_CHANGES)
            if wait:
                await _send_429(send, wait)
                return
        await self.app(scope, receive, send)


async def _send_429(send, wait: float) -> None:
    body = b'{"detail":"' + RATE_LIMITED.encode() + b'"}'
    await send(
        {
            "type": "http.response.start",
            "status": 429,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode()),
                (b"retry-after", str(max(1, math.ceil(wait))).encode()),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})
