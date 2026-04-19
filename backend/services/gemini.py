"""
Gemini integration for outfit visualization.

Pipeline:
  1. Analyze clothing images → structured garment descriptions
  2. Plan NUM_OUTFITS distinct outfits using those garments + constraints
  3. Generate one image per outfit plan (parallel)

Models (configurable via env):
  GEMINI_ANALYSIS_MODEL  – multimodal text model for steps 1 & 2
  GEMINI_IMAGE_MODEL     – image-generation-capable model for step 3
"""

import asyncio
import base64
import json
import os
import re
import time
from typing import Any, Callable, Dict, List

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

ANALYSIS_MODEL: str = os.getenv("GEMINI_ANALYSIS_MODEL", "gemini-2.5-flash")
IMAGE_GEN_MODEL: str = os.getenv(
    "GEMINI_IMAGE_MODEL", "gemini-3.1-flash-image-preview"
)
NUM_OUTFITS: int = int(os.getenv("NUM_OUTFITS", "3"))  # default: 3 outfits

RETRY_ATTEMPTS: int = int(os.getenv("GEMINI_RETRY_ATTEMPTS", "3"))
RETRY_BASE_DELAY: float = float(os.getenv("GEMINI_RETRY_BASE_DELAY", "1.5"))


def _client() -> genai.Client:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set.")
    return genai.Client(api_key=api_key)


def _call_with_retry(fn: Callable, *args, **kwargs):
    """Retry a Gemini SDK call on transient 5xx / ServerError.

    Gemini's `gemini-2.5-*` text models frequently return 503 UNAVAILABLE
    under load. A short exponential backoff usually clears it.
    """
    last_exc: Exception | None = None
    for attempt in range(RETRY_ATTEMPTS):
        try:
            return fn(*args, **kwargs)
        except genai_errors.ServerError as exc:
            last_exc = exc
            if attempt == RETRY_ATTEMPTS - 1:
                break
            time.sleep(RETRY_BASE_DELAY * (2 ** attempt))
    assert last_exc is not None
    raise last_exc


# ---------------------------------------------------------------------------
# Step 1: Analyze clothing items
# ---------------------------------------------------------------------------

def _analyze_garments_sync(client: genai.Client, clothing_items: List[Dict]) -> str:
    """Send all clothing images to Gemini and get structured descriptions."""
    category_lines = "\n".join(
        f"  Item {i + 1}: {it.get('category', 'clothes').upper()}"
        for i, it in enumerate(clothing_items)
    )
    parts: List[types.Part] = [
        types.Part.from_text(
            text=(
                f"You are a professional fashion analyst. I'm uploading {len(clothing_items)} item images. "
                "Each item has a wardrobe bucket — use it to focus your analysis "
                "(CLOTHES = garments, SHOES = footwear, ACCESSORIES = bags/hats/jewellery/belts/etc.):\n"
                f"{category_lines}\n\n"
                "For EACH item, provide a concise description covering:\n"
                "  - Item number (1, 2, 3, …)\n"
                "  - Bucket (CLOTHES / SHOES / ACCESSORIES)\n"
                "  - Type (e.g. t-shirt, jeans, blazer, sneakers, baseball cap, tote)\n"
                "  - Primary color(s)\n"
                "  - Pattern / texture (solid, striped, floral, denim, etc.)\n"
                "  - Fit or size notes (slim, oversized, chunky, delicate…)\n"
                "  - Formality (casual / smart-casual / business / formal)\n\n"
                "Be specific and concise. Use a numbered list."
            )
        )
    ]

    for item in clothing_items:
        parts.append(
            types.Part.from_bytes(data=item["data"], mime_type=item["content_type"])
        )

    response = _call_with_retry(
        client.models.generate_content,
        model=ANALYSIS_MODEL,
        contents=parts,
    )
    return response.text


# ---------------------------------------------------------------------------
# Step 2: Plan outfits
# ---------------------------------------------------------------------------

def _plan_outfits_sync(
    client: genai.Client,
    person_image_data: bytes,
    person_content_type: str,
    garment_descriptions: str,
    constraints: Dict[str, Any],
) -> List[Dict]:
    """Given garment descriptions + constraints, plan NUM_OUTFITS outfits."""
    style = constraints.get("style", "casual")
    weather = constraints.get("weather", "mild")
    time_of_day = constraints.get("time_of_day", "afternoon")
    occasion = constraints.get("occasion", "everyday")
    notes = constraints.get("notes", "")

    prompt = f"""You are an expert personal stylist. Using ONLY the clothing items described below (the user's actual wardrobe), plan exactly {NUM_OUTFITS} distinct outfit combinations.

=== WARDROBE ===
{garment_descriptions}

=== CONSTRAINTS ===
Style:      {style}
Weather:    {weather}
Time:       {time_of_day}
Occasion:   {occasion}
{"Notes:     " + notes if notes else ""}

=== INSTRUCTIONS ===
- Each outfit must be meaningfully different from the others.
- Use only items from the wardrobe list above.
- Respect ALL constraints (weather-appropriate layers, occasion formality, etc.).
- For "image_prompt", write a vivid, specific visual description (colors, silhouette, styling details) suitable for an AI image generator — as if describing a fashion lookbook photo. Include details about how items are worn together.

Return ONLY a valid JSON array (no markdown fences, no extra text) with exactly {NUM_OUTFITS} objects:
[
  {{
    "name": "Short outfit name",
    "items_used": ["Item 1: ...", "Item 3: ..."],
    "styling_notes": "How to wear it — tucked, layered, accessories, etc.",
    "image_prompt": "Detailed visual description for image generation"
  }}
]"""

    parts: List[types.Part] = [
        types.Part.from_bytes(data=person_image_data, mime_type=person_content_type),
        types.Part.from_text(text=prompt),
    ]

    response = _call_with_retry(
        client.models.generate_content,
        model=ANALYSIS_MODEL,
        contents=parts,
    )

    raw = response.text.strip()

    # Strip markdown code fences if present
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    raw = raw.strip()

    plans: List[Dict] = json.loads(raw)
    return plans[:NUM_OUTFITS]


# ---------------------------------------------------------------------------
# Step 3: Generate outfit images
# ---------------------------------------------------------------------------

def _generate_single_image_sync(
    client: genai.Client,
    outfit_plan: Dict,
    constraints: Dict[str, Any],
    index: int,
    person_image_data: bytes,
    person_content_type: str,
) -> Dict:
    """Generate one outfit visualization showing the actual user wearing the outfit."""
    style = constraints.get("style", "casual")
    occasion = constraints.get("occasion", "everyday")
    weather = constraints.get("weather", "mild")

    prompt = (
        f"This is a photo of a real person. Generate a new photo of this exact same person "
        f"wearing the following outfit: {outfit_plan['image_prompt']} "
        f"Preserve their face, skin tone, hair, and body shape precisely. "
        f"Style: {style}. Occasion: {occasion}. Weather: {weather}. "
        "Full-body shot. Natural lighting. Realistic photography style."
    )

    try:
        response = _call_with_retry(
            client.models.generate_content,
            model=IMAGE_GEN_MODEL,
            contents=[
                types.Part.from_bytes(data=person_image_data, mime_type=person_content_type),
                types.Part.from_text(text=prompt),
            ],
            config=types.GenerateContentConfig(
                response_modalities=["TEXT", "IMAGE"],
            ),
        )

        image_b64: str | None = None
        image_mime: str = "image/png"
        caption: str = outfit_plan.get("name", f"Outfit {index + 1}")

        for part in response.candidates[0].content.parts:
            if part.inline_data is not None:
                image_b64 = base64.b64encode(part.inline_data.data).decode("utf-8")
                image_mime = part.inline_data.mime_type or "image/png"
            elif hasattr(part, "text") and part.text:
                caption = part.text.strip() or caption

        return {
            "index": index + 1,
            "name": outfit_plan["name"],
            "items_used": outfit_plan.get("items_used", []),
            "styling_notes": outfit_plan.get("styling_notes", ""),
            "image_data": image_b64,
            "image_mime": image_mime if image_b64 else None,
            "has_image": image_b64 is not None,
            "caption": caption,
            "error": None,
        }

    except Exception as exc:
        return {
            "index": index + 1,
            "name": outfit_plan["name"],
            "items_used": outfit_plan.get("items_used", []),
            "styling_notes": outfit_plan.get("styling_notes", ""),
            "image_data": None,
            "image_mime": None,
            "has_image": False,
            "caption": outfit_plan["name"],
            "error": str(exc),
        }


# ---------------------------------------------------------------------------
# Public async entry point
# ---------------------------------------------------------------------------

async def generate_outfit_visualizations(
    person_image_data: bytes,
    person_content_type: str,
    clothing_items: List[Dict],
    constraints: Dict[str, Any],
) -> List[Dict]:
    """
    Full pipeline: analyze → plan → generate images.
    Runs Gemini SDK calls in a thread pool to avoid blocking the event loop.
    """
    client = _client()

    # Step 1: analyze garments (blocking SDK call → thread)
    garment_descriptions: str = await asyncio.to_thread(
        _analyze_garments_sync, client, clothing_items
    )

    # Step 2: plan outfits (blocking SDK call → thread)
    outfit_plans: List[Dict] = await asyncio.to_thread(
        _plan_outfits_sync,
        client,
        person_image_data,
        person_content_type,
        garment_descriptions,
        constraints,
    )

    # Step 3: generate images in parallel, passing person photo to each
    image_tasks = [
        asyncio.to_thread(
            _generate_single_image_sync,
            client, plan, constraints, i,
            person_image_data, person_content_type,
        )
        for i, plan in enumerate(outfit_plans)
    ]
    results: List[Dict] = await asyncio.gather(*image_tasks)

    return results
