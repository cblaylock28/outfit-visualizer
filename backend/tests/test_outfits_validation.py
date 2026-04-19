"""
Input-validation tests for POST /api/outfits/generate.
The Gemini service is patched out so these tests are fast and offline.
"""
from unittest.mock import AsyncMock, patch

import pytest

from tests.conftest import make_image_bytes, MOCK_OUTFITS

URL = "/api/outfits/generate"

VALID_FIELDS = {
    "style": "casual",
    "weather": "mild",
    "time_of_day": "afternoon",
    "occasion": "everyday",
    "notes": "",
}


def _upload_file(data: bytes, filename: str = "img.jpg", content_type: str = "image/jpeg"):
    return (filename, data, content_type)


def _post(client, person=None, clothing=None, fields=None):
    """Helper: build and send a multipart request."""
    if person is None:
        person = make_image_bytes()
    if clothing is None:
        clothing = [make_image_bytes()]
    if fields is None:
        fields = VALID_FIELDS

    files = [("person_image", _upload_file(person))]
    for img in clothing:
        files.append(("clothing_images", _upload_file(img)))

    return client.post(URL, files=files, data=fields)


# ---------------------------------------------------------------------------
# Happy-path baseline
# ---------------------------------------------------------------------------

def test_valid_request_returns_200(client):
    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = _post(client)

    assert r.status_code == 200
    body = r.json()
    assert "outfits" in body
    assert body["count"] == 3
    assert len(body["outfits"]) == 3


def test_response_shape(client):
    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = _post(client)

    outfit = r.json()["outfits"][0]
    required_keys = {"index", "name", "items_used", "styling_notes",
                     "image_data", "image_mime", "has_image", "caption", "error"}
    assert required_keys.issubset(outfit.keys())


# ---------------------------------------------------------------------------
# Missing required fields → 422 Unprocessable Entity
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("drop_field", ["style", "weather", "time_of_day", "occasion"])
def test_missing_form_field_returns_422(client, drop_field):
    fields = {k: v for k, v in VALID_FIELDS.items() if k != drop_field}
    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = _post(client, fields=fields)
    assert r.status_code == 422


def test_missing_person_image_returns_422(client):
    files = [("clothing_images", _upload_file(make_image_bytes()))]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 422


def test_missing_clothing_images_returns_400(client):
    """clothing_images is now optional; omitting both uploads and catalog IDs → 400."""
    files = [("person_image", _upload_file(make_image_bytes()))]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400
    assert "at least one" in r.json()["detail"].lower()


# ---------------------------------------------------------------------------
# File-type validation → 400
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("mime,filename", [
    ("text/plain", "outfit.txt"),
    ("application/pdf", "resume.pdf"),
    ("video/mp4", "clip.mp4"),
    ("image/gif", "anim.gif"),   # GIF is not in ALLOWED_MIME_TYPES
])
def test_bad_person_image_type_returns_400(client, mime, filename):
    files = [
        ("person_image", (filename, b"fake-data", mime)),
        ("clothing_images", _upload_file(make_image_bytes())),
    ]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400
    assert "unsupported file type" in r.json()["detail"].lower()


def test_bad_clothing_image_type_returns_400(client):
    files = [
        ("person_image", _upload_file(make_image_bytes())),
        ("clothing_images", ("doc.pdf", b"fake", "application/pdf")),
    ]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400


# ---------------------------------------------------------------------------
# File-size validation → 400
# ---------------------------------------------------------------------------

def test_oversized_person_image_returns_400(client):
    big = b"x" * (11 * 1024 * 1024)  # 11 MB
    files = [
        ("person_image", ("big.jpg", big, "image/jpeg")),
        ("clothing_images", _upload_file(make_image_bytes())),
    ]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400
    assert "10 mb" in r.json()["detail"].lower()


def test_oversized_clothing_image_returns_400(client):
    big = b"x" * (11 * 1024 * 1024)
    files = [
        ("person_image", _upload_file(make_image_bytes())),
        ("clothing_images", ("big.jpg", big, "image/jpeg")),
    ]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400


# ---------------------------------------------------------------------------
# Item count validation → 400
# ---------------------------------------------------------------------------

def test_too_many_clothing_items_returns_400(client):
    files = [("person_image", _upload_file(make_image_bytes()))]
    for i in range(16):  # MAX is 15
        files.append(("clothing_images", _upload_file(make_image_bytes(), f"item{i}.jpg")))

    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400
    assert "too many" in r.json()["detail"].lower()


def test_zero_clothing_items_returns_400(client):
    """No uploads and no catalog IDs → 400 from our own validation."""
    files = [("person_image", _upload_file(make_image_bytes()))]
    r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 400


def test_max_clothing_items_is_accepted(client):
    """Exactly 15 items should be accepted."""
    files = [("person_image", _upload_file(make_image_bytes()))]
    for i in range(15):
        files.append(("clothing_images", _upload_file(make_image_bytes(), f"item{i}.jpg")))

    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = client.post(URL, files=files, data=VALID_FIELDS)

    assert r.status_code == 200


# ---------------------------------------------------------------------------
# Optional notes field
# ---------------------------------------------------------------------------

def test_notes_is_optional(client):
    fields = {k: v for k, v in VALID_FIELDS.items() if k != "notes"}
    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = _post(client, fields=fields)
    assert r.status_code == 200


def test_webp_image_accepted(client):
    files = [
        ("person_image", _upload_file(make_image_bytes("PNG"), "p.webp", "image/webp")),
        ("clothing_images", _upload_file(make_image_bytes())),
    ]
    with patch(
        "routers.outfits.generate_outfit_visualizations",
        new=AsyncMock(return_value=MOCK_OUTFITS),
    ):
        r = client.post(URL, files=files, data=VALID_FIELDS)
    assert r.status_code == 200
