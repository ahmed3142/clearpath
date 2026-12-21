"""Counts for monitoring, served in the Prometheus text format at GET /metrics.

The counts live in this one process, so they start again at zero when the API restarts. Prometheus
and Grafana read a counter that drops back as a restart, not as a fall. The endpoint is off unless
CLEARPATH_METRICS_TOKEN is set, and then it answers only a request that carries that token.
"""

import threading
import time
from collections import defaultdict

from starlette.types import ASGIApp, Message, Receive, Scope, Send

PATH = "/metrics"
# Upper bounds of the response-time histogram, in seconds. An AI read takes 5 to 30 seconds.
BUCKETS = (0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 20.0, 30.0, 60.0)
# Paths no route serves, such as scanners' guesses, share one series instead of one each.
UNMATCHED = "unmatched"


def _label(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def _labels(**pairs: str) -> str:
    return "{" + ",".join(f'{name}="{_label(value)}"' for name, value in pairs.items()) + "}"


class Metrics:
    """Requests, response times and invoice reads since this process started."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.started = time.time()
        self._requests: defaultdict[tuple[str, str, str], int] = defaultdict(int)
        self._buckets: defaultdict[str, list[int]] = defaultdict(lambda: [0] * len(BUCKETS))
        self._seconds: defaultdict[str, float] = defaultdict(float)
        self._timed: defaultdict[str, int] = defaultdict(int)
        self._reads: defaultdict[str, int] = defaultdict(int)
        self._fallbacks: defaultdict[str, int] = defaultdict(int)

    def record_request(self, method: str, route: str, status: int, seconds: float) -> None:
        with self._lock:
            self._requests[(method, route, str(status))] += 1
            counts = self._buckets[route]
            for i, bound in enumerate(BUCKETS):
                if seconds <= bound:
                    counts[i] += 1
            self._seconds[route] += seconds
            self._timed[route] += 1

    def record_read(self, reader: str, fallback: str | None = None) -> None:
        """One invoice read by `reader`; `fallback` says why the backup read it, if it did."""
        with self._lock:
            self._reads[reader] += 1
            if fallback:
                self._fallbacks[fallback] += 1

    def render(self, version: str, ai_used: int, ai_limit: int) -> str:
        with self._lock:
            out = [
                "# HELP clearpath_build_info The API's version.",
                "# TYPE clearpath_build_info gauge",
                f"clearpath_build_info{_labels(version=version)} 1",
                "# HELP clearpath_process_start_time_seconds When this process started, Unix time.",
                "# TYPE clearpath_process_start_time_seconds gauge",
                f"clearpath_process_start_time_seconds {self.started:.3f}",
                "# HELP clearpath_http_requests_total Requests answered, by route and status.",
                "# TYPE clearpath_http_requests_total counter",
            ]
            for (method, route, status), n in sorted(self._requests.items()):
                labels = _labels(method=method, route=route, status=status)
                out.append(f"clearpath_http_requests_total{labels} {n}")
            out += [
                "# HELP clearpath_http_request_duration_seconds Time to answer, by route.",
                "# TYPE clearpath_http_request_duration_seconds histogram",
            ]
            for route in sorted(self._buckets):
                for bound, n in zip(BUCKETS, self._buckets[route], strict=True):
                    out.append(
                        "clearpath_http_request_duration_seconds_bucket"
                        f"{_labels(route=route, le=str(bound))} {n}"
                    )
                inf = _labels(route=route, le="+Inf")
                out.append(
                    f"clearpath_http_request_duration_seconds_bucket{inf} {self._timed[route]}"
                )
                out.append(
                    f"clearpath_http_request_duration_seconds_sum{_labels(route=route)} "
                    f"{self._seconds[route]:.6f}"
                )
                out.append(
                    f"clearpath_http_request_duration_seconds_count{_labels(route=route)} "
                    f"{self._timed[route]}"
                )
            out += [
                "# HELP clearpath_invoice_reads_total Invoices read, by the reader that read them.",
                "# TYPE clearpath_invoice_reads_total counter",
            ]
            for reader, n in sorted(self._reads.items()):
                out.append(f"clearpath_invoice_reads_total{_labels(reader=reader)} {n}")
            out += [
                "# HELP clearpath_reader_fallbacks_total Reads the offline reader did instead of "
                "the AI one: daily_limit when the day's AI reads were used, error when it failed.",
                "# TYPE clearpath_reader_fallbacks_total counter",
            ]
            for reason, n in sorted(self._fallbacks.items()):
                out.append(f"clearpath_reader_fallbacks_total{_labels(reason=reason)} {n}")
        out += [
            "# HELP clearpath_ai_reads_used_today Paid AI reads counted today (UTC).",
            "# TYPE clearpath_ai_reads_used_today gauge",
            f"clearpath_ai_reads_used_today {ai_used}",
            "# HELP clearpath_ai_reads_daily_limit Paid AI reads allowed a day, in all.",
            "# TYPE clearpath_ai_reads_daily_limit gauge",
            f"clearpath_ai_reads_daily_limit {ai_limit}",
        ]
        return "\n".join(out) + "\n"


class MetricsMiddleware:
    """Times every request and counts it under its route's template, such as /v1/tariff/{code}."""

    def __init__(self, app: ASGIApp, metrics: Metrics) -> None:
        self._app = app
        self._metrics = metrics

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"] == PATH:
            await self._app(scope, receive, send)
            return
        start = time.perf_counter()
        status = 500  # what the client gets if the app raises before it answers

        async def capture(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self._app(scope, receive, capture)
        finally:
            route = getattr(scope.get("route"), "path", None) or UNMATCHED
            self._metrics.record_request(
                scope["method"], route, status, time.perf_counter() - start
            )
