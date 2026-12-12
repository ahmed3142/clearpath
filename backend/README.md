# ClearPath API

FastAPI, Python 3.12, managed with [uv](https://docs.astral.sh/uv/).

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload       # http://localhost:8000/docs
uv run pytest --cov=app --cov-fail-under=80
uv run ruff check . && uv run ruff format --check .
```

| Endpoint | What it does |
|---|---|
| `GET /health` | Version and status |
| `POST /v1/duty/calculate` | CD, RD, SD, VAT, AT and AIT for every line of a consignment, and the totals |

Every response has the same shape: `{ "success": bool, "data": ..., "error": string | null }`.

The duty engine is plain arithmetic in `app/duty/engine.py`, with the legal basis for each tax at the top of the file. `tests/fixtures/mockup_duty.json` holds the figures the Round 1 mockup published; the engine has to reproduce them to the taka.
