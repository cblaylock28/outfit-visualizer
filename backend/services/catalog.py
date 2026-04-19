"""
SQLite-backed catalog service.

All queries go through this module so the rest of the app never imports sqlite3 directly.
If catalog.db doesn't exist yet (not seeded), every function returns empty results
rather than crashing — the app works fine without the catalog.
"""

import os
import sqlite3
from typing import Any

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "catalog.db")

CATALOG_PAGE_SIZE = 24


def _conn() -> sqlite3.Connection | None:
    if not os.path.isfile(DB_PATH):
        return None
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def is_seeded() -> bool:
    conn = _conn()
    if not conn:
        return False
    try:
        count = conn.execute("SELECT COUNT(*) FROM catalog_items").fetchone()[0]
        return count > 0
    except Exception:
        return False
    finally:
        conn.close()


def get_filters() -> dict[str, list[str]]:
    """Return distinct non-empty values for each filterable column."""
    conn = _conn()
    if not conn:
        return {}
    try:
        def distinct(col: str) -> list[str]:
            rows = conn.execute(
                f"SELECT DISTINCT {col} FROM catalog_items "
                f"WHERE {col} IS NOT NULL AND {col} != '' ORDER BY {col}"
            ).fetchall()
            return [r[0] for r in rows]

        return {
            "master_categories": distinct("master_category"),
            "article_types":     distinct("article_type"),
            "genders":           distinct("gender"),
            "base_colours":      distinct("base_colour"),
            "usages":            distinct("usage"),
            "seasons":           distinct("season"),
        }
    finally:
        conn.close()


def get_items(
    *,
    master_category: str = "",
    article_type: str = "",
    gender: str = "",
    base_colour: str = "",
    usage: str = "",
    search: str = "",
    limit: int = CATALOG_PAGE_SIZE,
    offset: int = 0,
) -> tuple[list[dict], int]:
    """
    Returns (items, total_count) matching the given filters.
    All filter args are optional; empty string means "no filter".
    """
    conn = _conn()
    if not conn:
        return [], 0

    try:
        clauses = []
        params: list[Any] = []

        if master_category:
            clauses.append("master_category = ?")
            params.append(master_category)
        if article_type:
            clauses.append("article_type = ?")
            params.append(article_type)
        if gender:
            clauses.append("gender = ?")
            params.append(gender)
        if base_colour:
            clauses.append("base_colour = ?")
            params.append(base_colour)
        if usage:
            clauses.append("usage = ?")
            params.append(usage)
        if search:
            clauses.append("name LIKE ?")
            params.append(f"%{search}%")

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""

        total = conn.execute(
            f"SELECT COUNT(*) FROM catalog_items {where}", params
        ).fetchone()[0]

        rows = conn.execute(
            f"SELECT product_id, name, master_category, sub_category, "
            f"article_type, base_colour, gender, season, usage "
            f"FROM catalog_items {where} "
            f"ORDER BY name LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()

        items = [dict(r) for r in rows]
        return items, total
    finally:
        conn.close()


def get_item_by_product_id(product_id: str) -> dict | None:
    conn = _conn()
    if not conn:
        return None
    try:
        row = conn.execute(
            "SELECT * FROM catalog_items WHERE product_id = ?", (product_id,)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_image_path(product_id: str) -> str | None:
    """Return the filesystem path to the product image, or None if not found."""
    item = get_item_by_product_id(product_id)
    if not item:
        return None
    path = item.get("image_path")
    if path and os.path.isfile(path):
        return path
    return None
