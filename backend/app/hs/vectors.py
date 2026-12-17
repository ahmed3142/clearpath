"""Precomputed vectors for every tariff line and subheading, and the files they belong to.

Encoding 13,000 tariff texts takes a minute, so tools.build_hs_index does it once and
stores the result here. The manifest records the fingerprints of the model, tokenizer and
wording files and the encoder's settings; if any of them changes without a rebuild, loading
stops instead of searching stale vectors.
"""

import hashlib
import json
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from app.hs.encoder import DATA_DIR, MAX_TOKENS, MODEL_FILE, QUERY_PREFIX, TOKENIZER_FILE
from app.hs.semantic import Vectors
from app.tariff.store import CURRENT_YEAR
from app.tariff.store import DATA_DIR as TARIFF_DATA_DIR

VECTORS_FILE = DATA_DIR / "vectors.npz"
MANIFEST_FILE = DATA_DIR / "vectors.json"
WORDING_FILE = TARIFF_DATA_DIR / CURRENT_YEAR / "wording.json"
SOURCES = {"model": MODEL_FILE, "tokenizer": TOKENIZER_FILE, "wording": WORDING_FILE}
SETTINGS = {"queryPrefix": QUERY_PREFIX, "maxTokens": MAX_TOKENS}
REBUILD = "Rebuild them: uv run python -m tools.build_hs_index"


class StaleVectorsError(RuntimeError):
    pass


def fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_wording(path: Path = WORDING_FILE) -> dict[str, list[str]]:
    """Each code's official wording, heading first (from tools.build_wording)."""
    return json.loads(path.read_text(encoding="utf-8"))["wording"]


def save_vectors(
    vectors: Vectors, out: Path = VECTORS_FILE, sources: Mapping[str, Path] = SOURCES
) -> dict:
    """Write the vectors (float16) and a manifest beside them; return the manifest."""
    np.savez(
        out,
        codes=np.array(vectors.codes),
        code_vectors=vectors.code_vectors.astype(np.float16),
        subheadings=np.array(vectors.subheadings),
        subheading_vectors=vectors.subheading_vectors.astype(np.float16),
    )
    manifest = {
        "builtAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "codes": len(vectors.codes),
        "subheadings": len(vectors.subheadings),
        "dimension": int(vectors.code_vectors.shape[1]),
        "sha256": {name: fingerprint(path) for name, path in sources.items()},
        "settings": SETTINGS,
    }
    out.with_suffix(".json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def load_vectors(path: Path = VECTORS_FILE, sources: Mapping[str, Path] = SOURCES) -> Vectors:
    """The stored vectors, if they were built from these files with these settings."""
    manifest = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
    built_from = manifest.get("sha256", {})
    for name, source in sources.items():
        if built_from.get(name) != fingerprint(source):
            raise StaleVectorsError(
                f"The HS vectors were built from another {name} file ({source.name}). {REBUILD}"
            )
    if manifest.get("settings") != SETTINGS:
        raise StaleVectorsError(
            f"The HS vectors were built with other encoder settings: {manifest.get('settings')}. "
            f"{REBUILD}"
        )
    with np.load(path, allow_pickle=False) as data:
        return Vectors(
            codes=tuple(data["codes"].tolist()),
            code_vectors=data["code_vectors"].astype(np.float32),
            subheadings=tuple(data["subheadings"].tolist()),
            subheading_vectors=data["subheading_vectors"].astype(np.float32),
        )


def check_codes(vectors: Vectors, wording: Mapping, tariff_codes: Iterable[str]) -> None:
    """Stop unless the vectors, the wording and the tariff list exactly the same codes."""
    tariff = set(tariff_codes)
    for name, codes in (("vectors", set(vectors.codes)), ("wording", set(wording))):
        if codes != tariff:
            missing, extra = sorted(tariff - codes)[:3], sorted(codes - tariff)[:3]
            raise StaleVectorsError(
                f"The HS {name} and the tariff list different codes "
                f"(missing {missing}, extra {extra}). Rebuild wording.json "
                f"(tools.build_wording), then the vectors (tools.build_hs_index)."
            )
