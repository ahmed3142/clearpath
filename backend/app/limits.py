"""Limits on how often one client may call the API, and on how much it may send.

Kept in this process's memory: a restart clears the counts, and a second copy of the API
would keep its own.
"""

import math
import time
from collections import OrderedDict
from datetime import date
from ipaddress import IPv6Address, ip_address

from fastapi.responses import JSONResponse
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import Settings
from app.responses import fail

MAX_CLIENTS = 10_000
HEALTH = "/health"
EXTRACT = "/v1/extract"


def client_key(client: tuple[str, int] | None, headers: Headers, trusted_header: str) -> str:
    """The address a request counts for.

    Anyone can send a header, so only the one named in the settings is read, and only its
    last address: the proxy nearest to us wrote that one, the client may have written the
    rest. Without a usable header it is the address that opened the connection.
    """
    claimed = ",".join(headers.getlist(trusted_header)) if trusted_header else ""
    for address in (claimed.rsplit(",", 1)[-1].strip(), client[0] if client else ""):
        try:
            ip = ip_address(address)
        except ValueError:
            continue
        if not isinstance(ip, IPv6Address):
            return str(ip)
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        # One IPv6 customer holds a whole /64; counting single addresses would be no limit.
        return str(IPv6Address(int(ip) >> 64 << 64))
    return "unknown"


class RateLimiter:
    """Each client may send `per_minute` requests at once, and gets them back over a minute.

    One number is kept per client: when its allowance will be full again. Past `max_clients`
    the one seen longest ago is forgotten, so many addresses cannot fill the memory.
    """

    def __init__(self, per_minute: int, max_clients: int = MAX_CLIENTS) -> None:
        self._cost = 60 / per_minute
        self._max_clients = max_clients
        self._full_at: OrderedDict[str, float] = OrderedDict()

    def __len__(self) -> int:
        return len(self._full_at)

    def wait(self, client: str, now: float) -> float:
        """Count a request and return 0, or the seconds until this client may send one."""
        full_at = max(self._full_at.get(client, now), now) + self._cost
        wait = full_at - now - 60
        # A hair over is float rounding, not a request too many.
        if wait > 1e-6:
            self._full_at.move_to_end(client)
            return wait
        self._full_at[client] = full_at
        self._full_at.move_to_end(client)
        if len(self._full_at) > self._max_clients:
            self._full_at.popitem(last=False)
        return 0


class DailyAllowance:
    """Paid AI reads a day: so many in all, and so many for each client address.

    A key on a public site can be spent by anyone who finds it. Once a day's allowance is used,
    uploads are read by the offline reader instead, so nobody is turned away and the key's
    budget is safe. Days are counted in UTC.
    """

    def __init__(self, total: int, per_client: int, max_clients: int = MAX_CLIENTS) -> None:
        self.total = total
        self.per_client = per_client
        self._max_clients = max_clients
        self._day: date | None = None
        self._used = 0
        self._by_client: OrderedDict[str, int] = OrderedDict()

    def used(self, day: date) -> int:
        """AI reads counted on that day."""
        return self._used if day == self._day else 0

    def take(self, client: str, day: date) -> str | None:
        """Count one AI read and return None, or say why there is none left today."""
        if day != self._day:
            self._day, self._used = day, 0
            self._by_client.clear()
        if self._used >= self.total:
            return "Today's limit on AI reads for this site is reached."
        used = self._by_client.get(client, 0)
        if used >= self.per_client:
            return "Today's limit on AI reads from your network is reached."
        self._used += 1
        self._by_client[client] = used + 1
        self._by_client.move_to_end(client)
        if len(self._by_client) > self._max_clients:
            self._by_client.popitem(last=False)
        return None


def _reads_a_document(scope: Scope) -> bool:
    return scope["method"] == "POST" and scope["path"] == EXTRACT


class RateLimitMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self._app = app
        self._header = settings.client_ip_header
        self._requests = RateLimiter(settings.requests_per_minute)
        self._extracts = RateLimiter(settings.extracts_per_minute)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["path"] != HEALTH:
            limiter = self._extracts if _reads_a_document(scope) else self._requests
            client = client_key(scope["client"], Headers(scope=scope), self._header)
            wait = math.ceil(limiter.wait(client, time.monotonic()))
            if wait:
                unit = "second" if wait == 1 else "seconds"
                message = f"Too many requests from your network. Please try again in {wait} {unit}."
                response = JSONResponse(
                    fail(message).model_dump(),
                    status_code=429,
                    headers={"Retry-After": str(wait)},
                )
                return await response(scope, receive, send)
        await self._app(scope, receive, send)


class BodyLimitMiddleware:
    """Refuses a body over the limit: at once by its Content-Length, or while it streams in."""

    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self._app = app
        self._body = (settings.max_body_kb * 1024, f"{settings.max_body_kb} KB")
        self._upload = (settings.max_upload_mb * 1024 * 1024, f"{settings.max_upload_mb} MB")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self._app(scope, receive, send)
        limit, shown = self._upload if _reads_a_document(scope) else self._body
        message = f"This is too large to send. The limit is {shown}."
        # The server has already refused a Content-Length that is not a number.
        if int(Headers(scope=scope).get("content-length", "0")) > limit:
            response = JSONResponse(fail(message).model_dump(), status_code=413)
            return await response(scope, receive, send)

        received = 0

        async def counted() -> Message:
            nonlocal received
            part = await receive()
            received += len(part.get("body", b""))
            if received > limit:
                # Raised while the route reads its body, so the app's own handler answers.
                raise HTTPException(413, message)
            return part

        await self._app(scope, counted, send)
