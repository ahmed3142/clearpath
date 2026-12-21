"""GET /metrics: off without a token, closed to the wrong one, and counting by route template."""

from datetime import date

from fastapi.testclient import TestClient

import app.main as main
from app.config import Settings
from app.limits import DailyAllowance
from app.metrics import Metrics

TOKEN = "test-token-for-metrics"


def make_client(monkeypatch, **settings) -> TestClient:
    chosen = Settings(_env_file=None, **settings)
    monkeypatch.setattr(main, "get_settings", lambda: chosen)
    return TestClient(main.create_app())


def scrape(client: TestClient) -> str:
    response = client.get("/metrics", headers={"Authorization": f"Bearer {TOKEN}"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain; version=0.0.4")
    return response.text


def test_metrics_are_off_without_a_token(monkeypatch):
    client = make_client(monkeypatch)

    assert client.get("/metrics").status_code == 404


def test_metrics_need_the_right_token(monkeypatch):
    client = make_client(monkeypatch, metrics_token=TOKEN)

    assert client.get("/metrics").status_code == 401
    wrong = client.get("/metrics", headers={"Authorization": "Bearer nope"})
    assert wrong.status_code == 401
    assert wrong.headers["www-authenticate"] == "Bearer"


def test_requests_are_counted_by_route_template_not_by_path(monkeypatch):
    client = make_client(monkeypatch, metrics_token=TOKEN)
    client.get("/health")
    client.get("/v1/tariff/8517.62.30")
    client.get("/v1/tariff/8518.30.00")
    client.get("/gradio_api/info")

    text = scrape(client)

    assert 'clearpath_http_requests_total{method="GET",route="/health",status="200"} 1' in text
    assert (
        'clearpath_http_requests_total{method="GET",route="/v1/tariff/{code}",status="200"} 2'
        in text
    )
    assert 'clearpath_http_requests_total{method="GET",route="unmatched",status="404"} 1' in text
    assert "8517.62.30" not in text
    assert "gradio" not in text
    assert 'clearpath_http_request_duration_seconds_count{route="/v1/tariff/{code}"} 2' in text
    assert (
        'clearpath_http_request_duration_seconds_bucket{route="/v1/tariff/{code}",le="+Inf"} 2'
        in text
    )
    assert 'route="/metrics"' not in text  # scrapes are not counted
    assert "clearpath_ai_reads_daily_limit 150" in text


def test_reads_and_fallbacks_render_with_their_labels():
    metrics = Metrics()
    metrics.record_read("claude")
    metrics.record_read("local", "daily_limit")
    metrics.record_read("local", "error")

    text = metrics.render("1.2.3", ai_used=7, ai_limit=150)

    assert 'clearpath_build_info{version="1.2.3"} 1' in text
    assert 'clearpath_invoice_reads_total{reader="claude"} 1' in text
    assert 'clearpath_invoice_reads_total{reader="local"} 2' in text
    assert 'clearpath_reader_fallbacks_total{reason="daily_limit"} 1' in text
    assert 'clearpath_reader_fallbacks_total{reason="error"} 1' in text
    assert "clearpath_ai_reads_used_today 7" in text


def test_histogram_buckets_count_every_request_at_or_under_their_bound():
    metrics = Metrics()
    metrics.record_request("POST", "/v1/extract", 200, 12.0)

    text = metrics.render("1", 0, 1)

    assert 'route="/v1/extract",le="10.0"} 0' in text
    assert 'route="/v1/extract",le="20.0"} 1' in text
    assert 'route="/v1/extract",le="+Inf"} 1' in text


def test_the_allowance_reports_reads_used_today_only():
    allowance = DailyAllowance(total=5, per_client=5)
    today = date(2026, 12, 21)
    allowance.take("a", today)
    allowance.take("b", today)

    assert allowance.used(today) == 2
    assert allowance.used(date(2026, 12, 22)) == 0


def test_an_upload_counts_one_read_by_the_reader_that_read_it(monkeypatch):
    from app.extract import routes
    from tests.extract_sample import invoice

    monkeypatch.setattr(routes, "get_settings", lambda: Settings(_env_file=None, reader="local"))
    client = make_client(monkeypatch, metrics_token=TOKEN)

    assert client.post("/v1/extract", files={"file": ("invoice.pdf", invoice())}).status_code == 200

    text = scrape(client)
    assert 'clearpath_invoice_reads_total{reader="local"} 1' in text
    assert "clearpath_reader_fallbacks_total{" not in text
