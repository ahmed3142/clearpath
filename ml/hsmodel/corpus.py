"""One text per 6-digit subheading, built from the tariff's full official wording.

The model learns to match a product to a subheading. A subheading's text is the path
its lines share (heading > group > ...) followed by its lines, so "Other" is read in
context: "Telephone sets > Other apparatus > Machines for reception: Router; Other".
"""


def _shared_start(paths: list[list[str]]) -> list[str]:
    shared: list[str] = []
    for parts in zip(*paths, strict=False):
        if len(set(parts)) != 1:
            break
        shared.append(parts[0])
    return shared


def subheading_texts(wording: dict[str, list[str]]) -> dict[str, str]:
    """Each subheading's text, in code order, from each 8-digit code's wording path."""
    groups: dict[str, list[list[str]]] = {}
    for code in sorted(wording):
        groups.setdefault(code[:7], []).append(wording[code])
    texts: dict[str, str] = {}
    for subheading, paths in groups.items():
        shared = _shared_start(paths)
        if len(shared) == min(len(path) for path in paths):
            shared = shared[:-1]  # keep each line's own words out of the shared part
        lines = dict.fromkeys(" > ".join(path[len(shared) :]) for path in paths)
        head = " > ".join(shared)
        body = "; ".join(lines)
        texts[subheading] = f"{head}: {body}" if head and len(lines) > 1 else _join(head, body)
    return texts


def _join(head: str, body: str) -> str:
    return f"{head} > {body}" if head else body
