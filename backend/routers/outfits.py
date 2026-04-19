import os
from typing import List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from services.gemini import generate_outfit_visualizations
from services import catalog as catalog_svc

router = APIRouter()

# Configurable limits (override via env vars)
MAX_CLOTHING_ITEMS: int = int(os.getenv("MAX_CLOTHING_ITEMS", "15"))
MAX_FILE_SIZE_MB: int = int(os.getenv("MAX_FILE_SIZE_MB", "10"))

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

ALLOWED_CATEGORIES = {"clothes", "shoes", "accessories"}


def _validate_image(file: UploadFile, data: bytes, label: str) -> None:
    """Raise HTTPException if the file fails type or size checks."""
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"{label}: unsupported file type '{content_type}'. "
                   f"Accepted: JPEG, PNG, WebP.",
        )
    max_bytes = MAX_FILE_SIZE_MB * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"{label} exceeds the {MAX_FILE_SIZE_MB} MB size limit.",
        )


@router.post("/outfits/generate")
async def generate_outfits(
    person_image: UploadFile = File(..., description="Full-body photo of the user"),
    clothing_images: List[UploadFile] = File(default=[], description="Uploaded clothing item images"),
    clothing_categories: Optional[str] = Form(default="", description="Comma-separated categories parallel to clothing_images"),
    catalog_item_ids: Optional[str] = Form(default="", description="Comma-separated catalog product IDs"),
    style: str = Form(..., description="Style preset, e.g. casual / streetwear / formal"),
    weather: str = Form(..., description="Weather condition, e.g. cold / mild / hot / rainy"),
    time_of_day: str = Form(..., description="Time of day, e.g. morning / afternoon / evening / night"),
    occasion: str = Form(..., description="Occasion, e.g. work / date / gym / travel / party"),
    notes: Optional[str] = Form(default="", description="Optional free-text notes"),
):
    """
    Accept a person photo + clothing sources + style constraints, return NUM_OUTFITS visualizations.

    Clothing can come from:
      - clothing_images: uploaded files (multipart)
      - catalog_item_ids: comma-separated IDs from the built-in catalog

    All uploaded images are processed ephemerally; nothing is persisted.
    """
    # --- parse catalog IDs ---
    raw_ids = [i.strip() for i in (catalog_item_ids or "").split(",") if i.strip()]

    # --- count check (combined) ---
    total_items = len(clothing_images) + len(raw_ids)
    if total_items == 0:
        raise HTTPException(
            status_code=400,
            detail="Provide at least one clothing item (upload or select from catalog).",
        )
    if total_items > MAX_CLOTHING_ITEMS:
        raise HTTPException(
            status_code=400,
            detail=f"Too many clothing items ({total_items}). Max is {MAX_CLOTHING_ITEMS}.",
        )

    # --- read & validate person image ---
    person_data = await person_image.read()
    _validate_image(person_image, person_data, "Person image")
    person_content_type = (person_image.content_type or "image/jpeg").split(";")[0].strip()

    # --- parse parallel category list (same order as clothing_images) ---
    raw_cats = [c.strip().lower() for c in (clothing_categories or "").split(",") if c.strip()]

    # --- read & validate uploaded clothing images ---
    clothing_items = []
    for idx, cf in enumerate(clothing_images):
        data = await cf.read()
        _validate_image(cf, data, f"Clothing image '{cf.filename}'")
        content_type = (cf.content_type or "image/jpeg").split(";")[0].strip()
        cat = raw_cats[idx] if idx < len(raw_cats) else "clothes"
        if cat not in ALLOWED_CATEGORIES:
            cat = "clothes"
        clothing_items.append({
            "filename": cf.filename or "unknown",
            "content_type": content_type,
            "data": data,
            "category": cat,
        })

    # --- resolve catalog items from disk ---
    for pid in raw_ids:
        item = catalog_svc.get_item_by_product_id(pid)
        if not item:
            raise HTTPException(status_code=404, detail=f"Catalog item '{pid}' not found.")
        img_path = item.get("image_path")
        if not img_path or not os.path.isfile(img_path):
            raise HTTPException(status_code=404, detail=f"Image for catalog item '{pid}' missing on disk.")
        with open(img_path, "rb") as fh:
            clothing_items.append({
                "filename": f"{pid}.jpg",
                "content_type": "image/jpeg",
                "data": fh.read(),
                "name": item.get("name", ""),
                "category": (item.get("category") or "clothes").lower(),
            })

    constraints = {
        "style":      style.strip(),
        "weather":    weather.strip(),
        "time_of_day": time_of_day.strip(),
        "occasion":   occasion.strip(),
        "notes":      (notes or "").strip(),
    }

    outfits = await generate_outfit_visualizations(
        person_image_data=person_data,
        person_content_type=person_content_type,
        clothing_items=clothing_items,
        constraints=constraints,
    )

    return {"outfits": outfits, "count": len(outfits)}
