"""Shared input validators for subscription / insurance payloads."""

from __future__ import annotations

import re
from datetime import date
from typing import Optional

_CURRENCY = re.compile(r"^[A-Za-z]{3}$")


def clean_text(v: Optional[str]) -> Optional[str]:
    """Strip; blank becomes None (used for optional names such as category/owner)."""
    if v is None:
        return None
    v = v.strip()
    return v or None


def required_text(v: str, what: str = "must not be empty") -> str:
    v = v.strip()
    if not v:
        raise ValueError(what)
    return v


def optional_non_blank(v: Optional[str], what: str) -> Optional[str]:
    """For PUT bodies: omitted is fine, but an explicit blank is not."""
    if v is None:
        return None
    return required_text(v, what)


def iso_date(v: Optional[str]) -> Optional[str]:
    """Accept None / '' (cleared) or a real calendar date as YYYY-MM-DD."""
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    try:
        date.fromisoformat(v)
    except ValueError as exc:
        raise ValueError("must be a valid date in YYYY-MM-DD format") from exc
    if len(v) != 10:
        raise ValueError("must be a valid date in YYYY-MM-DD format")
    return v


def amount_value(v: Optional[float]) -> Optional[float]:
    if v is None:
        return None
    if v != v or v in (float("inf"), float("-inf")):
        raise ValueError("must be a finite number")
    if v < 0:
        raise ValueError("must not be negative")
    return v


def currency_code(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    v = v.strip()
    if not _CURRENCY.match(v):
        raise ValueError("must be a 3-letter currency code such as EUR")
    return v.upper()


_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def csv_safe_cell(value: object) -> object:
    """Neutralise spreadsheet formula injection in exported text cells.

    A text cell starting with = + - @ would run as a formula in Excel/Sheets;
    prefixing a single quote makes it literal. Numbers are left untouched.
    """
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value


def safe_filename_part(name: str) -> str:
    """Reduce a user-supplied name to characters safe inside a quoted header filename."""
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", name.strip()).strip("._")
    return cleaned or "export"
