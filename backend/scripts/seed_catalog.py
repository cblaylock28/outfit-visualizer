"""
One-time seed script: downloads the Kaggle fashion dataset and populates catalog.db.

Usage (from backend/ directory, with venv active):
    python -m scripts.seed_catalog

Requirements:
    - kagglehub installed  (pip install kagglehub)
    - Kaggle credentials at ~/.kaggle/kaggle.json  OR  env vars
      KAGGLE_USERNAME and KAGGLE_KEY

The script is idempotent: re-running it refreshes the data in place.
"""

import csv
import os
import sqlite3
import sys

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "catalog.db")


def find_dataset_files(base_path: str):
    """Walk the downloaded directory tree and locate styles.csv + images/."""
    for root, dirs, files in os.walk(base_path):
        if "styles.csv" in files:
            styles_csv = os.path.join(root, "styles.csv")
            images_dir = os.path.join(root, "images")
            if os.path.isdir(images_dir):
                return styles_csv, images_dir
    return None, None


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS catalog_items (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id    TEXT    UNIQUE NOT NULL,
            name          TEXT,
            master_category TEXT,
            sub_category  TEXT,
            article_type  TEXT,
            base_colour   TEXT,
            gender        TEXT,
            season        TEXT,
            usage         TEXT,
            image_path    TEXT    NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_cat    ON catalog_items(master_category);
        CREATE INDEX IF NOT EXISTS idx_art    ON catalog_items(article_type);
        CREATE INDEX IF NOT EXISTS idx_gender ON catalog_items(gender);
        CREATE INDEX IF NOT EXISTS idx_usage  ON catalog_items(usage);
        CREATE INDEX IF NOT EXISTS idx_colour ON catalog_items(base_colour);
    """)
    conn.commit()


def seed(limit: int | None = None) -> None:
    try:
        import kagglehub
    except ImportError:
        print("ERROR: kagglehub not installed. Run:  pip install kagglehub")
        sys.exit(1)

    print("Downloading dataset (this may take a while the first time)…")
    dataset_path = kagglehub.dataset_download(
        "paramaggarwal/fashion-product-images-dataset"
    )
    print(f"Dataset path: {dataset_path}")

    styles_csv, images_dir = find_dataset_files(dataset_path)
    if not styles_csv:
        print("ERROR: Could not locate styles.csv inside the downloaded dataset.")
        sys.exit(1)

    print(f"styles.csv : {styles_csv}")
    print(f"images/    : {images_dir}")

    conn = sqlite3.connect(DB_PATH)
    create_schema(conn)

    # Clear existing rows so a re-run is idempotent
    conn.execute("DELETE FROM catalog_items")
    conn.commit()

    inserted = 0
    skipped = 0

    with open(styles_csv, encoding="utf-8", errors="replace") as fh:
        reader = csv.DictReader(fh)
        batch = []

        for row in reader:
            if limit and inserted >= limit:
                break

            pid = (row.get("id") or "").strip()
            if not pid:
                skipped += 1
                continue

            img_path = os.path.join(images_dir, f"{pid}.jpg")
            if not os.path.isfile(img_path):
                skipped += 1
                continue

            batch.append((
                pid,
                (row.get("productDisplayName") or "").strip(),
                (row.get("masterCategory") or "").strip(),
                (row.get("subCategory") or "").strip(),
                (row.get("articleType") or "").strip(),
                (row.get("baseColour") or "").strip(),
                (row.get("gender") or "").strip(),
                (row.get("season") or "").strip(),
                (row.get("usage") or "").strip(),
                img_path,
            ))
            inserted += 1

            if len(batch) >= 500:
                conn.executemany(
                    """INSERT OR REPLACE INTO catalog_items
                       (product_id, name, master_category, sub_category,
                        article_type, base_colour, gender, season, usage, image_path)
                       VALUES (?,?,?,?,?,?,?,?,?,?)""",
                    batch,
                )
                conn.commit()
                batch.clear()
                print(f"  {inserted} items seeded…", end="\r")

        if batch:
            conn.executemany(
                """INSERT OR REPLACE INTO catalog_items
                   (product_id, name, master_category, sub_category,
                    article_type, base_colour, gender, season, usage, image_path)
                   VALUES (?,?,?,?,?,?,?,?,?,?)""",
                batch,
            )
            conn.commit()

    conn.close()
    print(f"\nDone! {inserted} items seeded ({skipped} skipped — no image file).")
    print(f"Database: {os.path.abspath(DB_PATH)}")


if __name__ == "__main__":
    # Optional: pass a number to seed only N items for quick testing
    # e.g.  python -m scripts.seed_catalog 500
    n = int(sys.argv[1]) if len(sys.argv) > 1 else None
    seed(limit=n)
