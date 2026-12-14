"""Keyword search for the 请求广场 lists (requests and forum posts).

The lists are small (at most a few hundred rows each), so a plain case-insensitive substring match
is enough and works for Chinese, which has no spaces to split words on.
"""

import re

# Characters that mean something to PostgREST's or=(...) syntax or to LIKE itself. A search for
# them is dropped rather than escaped: nobody searches for "%" or "(", and a stray one must not
# turn into a wildcard or break the filter.
_SPECIAL = re.compile(r'[%_*,()"\\]')
MAX_QUERY = 50


def clean(q: str | None) -> str:
    """The search text as it is matched: special characters out, spaces squeezed, capped."""
    if not q:
        return ""
    text = _SPECIAL.sub(" ", q)
    return " ".join(text.split())[:MAX_QUERY]


def any_field(
    fields: list[str], q: str | None, *, column: str | None = None, values: list[str] | None = None
) -> str | None:
    """A PostgREST or-filter: one of `fields` contains `q`, or `column` is one of `values` (the
    subjects whose Chinese or English name matched, worked out by the page). None when there is
    nothing to search for."""
    text = clean(q)
    if not text:
        return None
    parts = [f"{field}.ilike.*{text}*" for field in fields]
    if column and values:
        quoted = ",".join('"' + clean(v) + '"' for v in values if clean(v))
        if quoted:
            parts.append(f"{column}.in.({quoted})")
    return ",".join(parts)
