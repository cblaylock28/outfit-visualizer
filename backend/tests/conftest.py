"""
Shared fixtures for the backend test suite.
"""
import io
import os

import pytest
from fastapi.testclient import TestClient
from PIL import Image

# Point at a fake key so the app doesn't crash on import
os.environ.setdefault("GEMINI_API_KEY", "test-key-not-real")

from main import app  # noqa: E402  (import after env is set)


@pytest.fixture
def client():
    """Synchronous ASGI test client."""
    with TestClient(app) as c:
        yield c


def make_image_bytes(fmt: str = "JPEG", size: tuple = (20, 20)) -> bytes:
    """Return minimal valid image bytes for the given format."""
    img = Image.new("RGB", size, color=(123, 45, 67))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture
def jpeg_image():
    return make_image_bytes("JPEG")


@pytest.fixture
def png_image():
    return make_image_bytes("PNG")


# A realistic-looking mock response from generate_outfit_visualizations
MOCK_OUTFITS = [
    {
        "index": i + 1,
        "name": f"Outfit {i + 1}",
        "items_used": [f"Item {i + 1}: blue jeans"],
        "styling_notes": "Tuck the shirt in.",
        "image_data": "aGVsbG8=",  # base64 "hello"
        "image_mime": "image/png",
        "has_image": True,
        "caption": f"Caption {i + 1}",
        "error": None,
    }
    for i in range(3)
]
