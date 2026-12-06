"""
WallOS / Wallos import service.

Fetches subscriptions from a self-hosted Wallos instance via its REST API
and converts them into SubControl subscriptions.

Wallos API
----------
GET  {base_url}/api/subscriptions?token={api_key}

Response shape (fields that matter):
    {
      "success": true,
      "subscriptions": [
        {
          "name": "Netflix",
          "price": 12.99,
          "currency_id": "EUR",
          "payment_cycle": "monthly",
          "next_payment_date": "2025-06-15",   // may be absent / null
          "category_name": "Entertainment",     // or "category": {"name": "..."}
          "inactive": 0,
          "logo": "netflix.png"                 // logo filename, not a full URL
        }
      ]
    }

Interval mapping (Wallos → SubControl)
---------------------------------------
monthly     → monthly
yearly      → yearly
weekly      → weekly
daily       → daily
quarterly   → quarterly
half-yearly → half-year
biannually  → half-year      (alternative Wallos label)
every2weeks → weekly         (approximate — not ideal, but avoids rejection)
"""

from __future__ import annotations

import ipaddress
import logging
import socket
from typing import Any

import aiosqlite
import httpx
from urllib.parse import urljoin, urlparse

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Interval normalisation
# ---------------------------------------------------------------------------

_INTERVAL_MAP: dict[str, str] = {
    "daily": "daily",
    "weekly": "weekly",
    "monthly": "monthly",
    "quarterly": "quarterly",
    "half-yearly": "half-year",
    "halfyearly": "half-year",
    "half_yearly": "half-year",
    "biannually": "half-year",
    "semi-annually": "half-year",
    "yearly": "yearly",
    "annually": "yearly",
    "annual": "yearly",
}

VALID_INTERVALS = {"daily", "weekly", "monthly", "quarterly", "half-year", "yearly"}



def _is_internal(addr: "ipaddress.IPv4Address | ipaddress.IPv6Address") -> bool:
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    return (
        addr.is_private or addr.is_loopback or addr.is_link_local
        or addr.is_reserved or addr.is_multicast or addr.is_unspecified
    )


def ensure_public_url(url: str) -> None:
    """Raise ValueError unless *url* is http(s) and every address its host
    resolves to (IPv4 and IPv6) is public.  Called before every request hop,
    so redirects to internal addresses are caught as well."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("url must start with http:// or https://")
    host = parsed.hostname
    try:
        addrs = [ipaddress.ip_address(host)]
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, parsed.port or None, proto=socket.IPPROTO_TCP)
        except socket.gaierror:
            return  # unresolvable: the request itself will fail, nothing to reach
        addrs = [ipaddress.ip_address(i[4][0]) for i in infos]
    if any(_is_internal(a) for a in addrs):
        raise ValueError("Private or internal addresses are not allowed")

def _normalise_interval(raw: str | None) -> str | None:
    """Map a Wallos payment_cycle string to a SubControl interval, or None."""
    if not raw:
        return None
    return _INTERVAL_MAP.get(raw.lower().strip())


# ---------------------------------------------------------------------------
# DB helpers (shared pattern with csv_import)
# ---------------------------------------------------------------------------


async def _load_id_map(table: str, db: aiosqlite.Connection) -> dict[str, int]:
    """Load every {name: id} pair from *table* (providers or categories) in one query."""
    async with db.execute(f"SELECT id, name FROM {table}") as cur:
        rows = await cur.fetchall()
    return {row["name"]: row["id"] for row in rows}


async def _bulk_create_missing(
    table: str, names: set[str], cache: dict[str, int], db: aiosqlite.Connection
) -> None:
    """
    Ensure every name in *names* has a row in *table* and an entry in *cache*.

    Batches the inserts with ``executemany`` instead of one round trip per
    name, then backfills *cache* with a single ``SELECT ... WHERE name IN``.
    """
    missing = [n for n in names if n not in cache]
    if not missing:
        return
    await db.executemany(
        f"INSERT OR IGNORE INTO {table} (name) VALUES (?)",
        [(n,) for n in missing],
    )
    placeholders = ",".join("?" for _ in missing)
    async with db.execute(
        f"SELECT id, name FROM {table} WHERE name IN ({placeholders})", missing
    ) as cur:
        rows = await cur.fetchall()
    cache.update({row["name"]: row["id"] for row in rows})


# ---------------------------------------------------------------------------
# Wallos response parsing
# ---------------------------------------------------------------------------


def _parse_subscription(raw: dict[str, Any]) -> dict[str, Any]:
    """
    Extract the relevant fields from a single Wallos subscription dict.

    Returns a normalised dict ready for insertion.
    Raises ValueError with a human-readable message for unusable rows.
    """
    name = (raw.get("name") or "").strip()
    if not name:
        raise ValueError("subscription has no name")

    # Price
    price = raw.get("price")
    try:
        amount = float(price)
    except (TypeError, ValueError):
        raise ValueError(f"cannot parse price '{price}' as a number")

    # Currency — Wallos uses "currency_id" (ISO code) or sometimes "currency"
    currency = (
        raw.get("currency_id") or raw.get("currency") or "EUR"
    ).strip().upper()

    # Interval
    raw_cycle = raw.get("payment_cycle") or raw.get("cycle") or ""
    interval = _normalise_interval(raw_cycle)
    if not interval:
        raise ValueError(
            f"unsupported payment_cycle '{raw_cycle}'; "
            f"expected one of {sorted(_INTERVAL_MAP)}"
        )

    # Category — Wallos may supply category_name directly or as a nested dict
    category_name: str | None = None
    if "category_name" in raw and raw["category_name"]:
        category_name = str(raw["category_name"]).strip() or None
    elif isinstance(raw.get("category"), dict):
        category_name = (raw["category"].get("name") or "").strip() or None

    # Last payment date — recurring_date stores the LAST payment, not the next.
    # Wallos may provide last_payment_date directly; if only next_payment_date
    # is available we subtract one interval to recover the last-payment date.
    recurring_date: str | None = None
    for key in ("last_payment_date", "payment_date_iso"):
        val = raw.get(key)
        if val and isinstance(val, str) and len(val) >= 10:
            recurring_date = val[:10]  # keep YYYY-MM-DD only
            break

    if not recurring_date:
        next_val = raw.get("next_payment_date")
        if next_val and isinstance(next_val, str) and len(next_val) >= 10:
            from datetime import date as _date
            from backend.services.dashboard import _INTERVAL_DELTAS
            next_date = _date.fromisoformat(next_val[:10])
            delta = _INTERVAL_DELTAS.get(interval, None)
            if delta is not None:
                recurring_date = (next_date - delta).isoformat()

    return {
        "name": name,
        "provider_name": name,  # use subscription name as provider fallback
        "amount": amount,
        "currency": currency,
        "recurring_interval": interval,
        "recurring_date": recurring_date,
        "category_name": category_name,
        "inactive": bool(raw.get("inactive", 0)),
    }


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------


async def import_from_wallos(
    base_url: str,
    api_key: str,
    bucket_id: str,
    db: aiosqlite.Connection,
    *,
    skip_inactive: bool = True,
    skip_duplicates: bool = True,
    timeout: float = 15.0,
) -> dict:
    """
    Fetch subscriptions from a Wallos instance and import them into *bucket_id*.

    Parameters
    ----------
    base_url:
        Root URL of the Wallos instance, e.g. ``"https://wallos.example.com"``.
        Trailing slashes are stripped automatically.
    api_key:
        Wallos API token.
    bucket_id:
        Target SubControl bucket (caller must verify it exists).
    db:
        Open aiosqlite connection.
    skip_inactive:
        If True (default), subscriptions with ``inactive=1`` are ignored.
    timeout:
        HTTP request timeout in seconds.

    Returns
    -------
    ``{"imported": int, "skipped": int, "failed": [{"name": str, "error": str}]}``
    """
    base_url = base_url.rstrip("/")
    url = f"{base_url}/api/subscriptions"

    logger.info("Fetching subscriptions from Wallos: %s", url)

    # Wallos expects the key as 'api_key' (also accepts 'apiKey') via $_REQUEST,
    # so it works with both GET query-param and POST form body.
    # We send it as a query parameter (GET) and also in the Authorization header
    # so the request survives nginx setups that strip query strings.
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Accept": "application/json",
        # A neutral User-Agent avoids nginx bot-filtering rules.
        "User-Agent": "SubControl/1.0",
    }

    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            target = url
            resp = None
            for _hop in range(4):  # follow a few redirects, re-checking each hop
                ensure_public_url(target)
                resp = await client.get(
                    target,
                    params={"api_key": api_key} if target == url else None,
                    headers=headers,
                )
                if resp.is_redirect and resp.headers.get("location"):
                    target = urljoin(target, resp.headers["location"])
                    continue
                break
            else:
                raise ValueError("Wallos redirected too many times")
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        body = exc.response.text[:300].strip()
        if status == 403:
            raise ValueError(
                "Wallos returned 403 Forbidden.\n\n"
                "The API path (/api/subscriptions) is blocked by the nginx reverse proxy "
                "before the request reaches Wallos itself. To fix this, add an allow rule "
                "to your nginx configuration for the /api/ location:\n\n"
                "    location /api/ {\n"
                "        allow all;   # or restrict to specific IPs\n"
                "        ...\n"
                "    }\n\n"
                "Other possible causes:\n"
                "• The Wallos URL points to a sub-path instead of the app root "
                "(e.g. use https://wallos.example.com, not https://example.com/wallos).\n"
                "• Basic-auth or IP-allowlist is configured on the nginx vhost."
            ) from exc
        if status == 401:
            raise ValueError(
                "Wallos returned 401 Unauthorized — the API key is invalid. "
                "Copy it from Wallos → Settings → API."
            ) from exc
        raise ValueError(
            f"Wallos API returned HTTP {status}: {body}"
        ) from exc
    except httpx.RequestError as exc:
        raise ValueError(f"Could not reach Wallos instance: {exc}") from exc
    except Exception as exc:
        raise ValueError(f"Unexpected error contacting Wallos: {exc}") from exc

    if not payload.get("success"):
        raise ValueError(
            f"Wallos API reported failure: {payload.get('error') or payload}"
        )

    raw_subs: list[dict] = payload.get("subscriptions") or payload.get("data") or []
    if not isinstance(raw_subs, list):
        raise ValueError("Wallos API response did not contain a subscription list")

    logger.info("Wallos returned %d subscription(s)", len(raw_subs))

    skipped = 0
    duplicates = 0
    failed: list[dict] = []
    valid_subs: list[dict] = []

    # A subscription with the same name and provider already in this bucket (or
    # earlier in this batch) counts as already imported: re-running is safe.
    seen: set[tuple[str, str]] = set()
    if skip_duplicates:
        async with db.execute(
            """
            SELECT lower(s.name) AS n, lower(coalesce(p.name, '')) AS p
            FROM subscriptions s LEFT JOIN providers p ON s.provider_id = p.id
            WHERE s.bucket_id = ?
            """,
            (bucket_id,),
        ) as cur:
            seen = {(r["n"], r["p"]) for r in await cur.fetchall()}
    needed_providers: set[str] = set()
    needed_categories: set[str] = set()

    for raw in raw_subs:
        try:
            sub = _parse_subscription(raw)
        except ValueError as exc:
            name = (raw.get("name") or "").strip() or "<unknown>"
            logger.debug("Wallos subscription '%s' parse error: %s", name, exc)
            failed.append({"name": name, "error": str(exc)})
            continue

        if skip_inactive and sub["inactive"]:
            skipped += 1
            continue

        key = (sub["name"].lower(), sub["provider_name"].lower())
        if skip_duplicates:
            if key in seen:
                duplicates += 1
                continue
            seen.add(key)

        needed_providers.add(sub["provider_name"])
        if sub["category_name"]:
            needed_categories.add(sub["category_name"])
        valid_subs.append(sub)

    # --- Resolve provider/category ids in bulk instead of up to 2 round
    #     trips per subscription ---
    try:
        provider_cache = await _load_id_map("providers", db)
        category_cache = await _load_id_map("categories", db)
        await _bulk_create_missing("providers", needed_providers, provider_cache, db)
        await _bulk_create_missing("categories", needed_categories, category_cache, db)

        if valid_subs:
            await db.executemany(
                """
                INSERT INTO subscriptions
                    (bucket_id, name, provider_id, recurring_interval,
                     recurring_date, amount, currency, category_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        bucket_id,
                        sub["name"],
                        provider_cache[sub["provider_name"]],
                        sub["recurring_interval"],
                        sub["recurring_date"],
                        sub["amount"],
                        sub["currency"],
                        category_cache.get(sub["category_name"]) if sub["category_name"] else None,
                    )
                    for sub in valid_subs
                ],
            )
        imported = len(valid_subs)
    except Exception as exc:
        logger.exception("Wallos import: bulk DB insert failed")
        imported = 0
        failed.extend({"name": sub["name"], "error": f"Database error: {exc}"} for sub in valid_subs)

    await db.commit()
    logger.info(
        "Wallos import complete: %d imported, %d skipped, %d duplicates, %d failed",
        imported, skipped, duplicates, len(failed),
    )
    return {"imported": imported, "skipped": skipped, "duplicates": duplicates, "failed": failed}
