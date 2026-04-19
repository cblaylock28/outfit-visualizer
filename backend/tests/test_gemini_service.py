"""
Unit tests for services/gemini.py.
All Google API calls are mocked — no network required.
"""
import asyncio
import base64
import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch, AsyncMock

import pytest

from services.gemini import (
    _analyze_garments_sync,
    _plan_outfits_sync,
    _generate_single_image_sync,
    generate_outfit_visualizations,
    NUM_OUTFITS,
)


# ---------------------------------------------------------------------------
# Helpers to build mock Gemini response objects
# ---------------------------------------------------------------------------

def _text_response(text: str):
    part = SimpleNamespace(text=text, inline_data=None)
    content = SimpleNamespace(parts=[part])
    candidate = SimpleNamespace(content=content)
    return SimpleNamespace(text=text, candidates=[candidate])


def _image_response(b64_data: str = "aGVsbG8=", mime: str = "image/png", caption: str = ""):
    raw = base64.b64decode(b64_data)
    inline = SimpleNamespace(data=raw, mime_type=mime)
    img_part = SimpleNamespace(inline_data=inline, text=None)
    parts = [img_part]
    if caption:
        txt_part = SimpleNamespace(inline_data=None, text=caption)
        parts.append(txt_part)
    content = SimpleNamespace(parts=parts)
    candidate = SimpleNamespace(content=content)
    return SimpleNamespace(candidates=[candidate])


def _fake_client(text_response=None, image_response=None):
    """Build a minimal mock genai.Client."""
    client = MagicMock()
    responses = []
    if text_response:
        responses.append(text_response)
    if image_response:
        responses.append(image_response)
    client.models.generate_content.side_effect = responses or [_text_response("ok")]
    return client


# ---------------------------------------------------------------------------
# _analyze_garments_sync
# ---------------------------------------------------------------------------

class TestAnalyzeGarments:
    def test_returns_model_text(self):
        mock_response = _text_response("Item 1: white t-shirt, casual")
        client = MagicMock()
        client.models.generate_content.return_value = mock_response

        items = [{"data": b"\xff\xd8", "content_type": "image/jpeg"}]
        result = _analyze_garments_sync(client, items)

        assert result == "Item 1: white t-shirt, casual"

    def test_calls_analysis_model(self):
        from services.gemini import ANALYSIS_MODEL
        client = MagicMock()
        client.models.generate_content.return_value = _text_response("desc")

        _analyze_garments_sync(client, [{"data": b"\x00", "content_type": "image/jpeg"}])

        call = client.models.generate_content.call_args
        model_used = call.kwargs.get("model") or (call.args[0] if call.args else None)
        assert model_used == ANALYSIS_MODEL

    def test_includes_all_clothing_items_in_request(self):
        client = MagicMock()
        client.models.generate_content.return_value = _text_response("desc")

        items = [
            {"data": b"\xff\xd8", "content_type": "image/jpeg"},
            {"data": b"\x89PNG", "content_type": "image/png"},
            {"data": b"\xff\xd8", "content_type": "image/jpeg"},
        ]
        _analyze_garments_sync(client, items)

        call = client.models.generate_content.call_args
        # contents is passed as keyword arg
        parts_passed = call.kwargs.get("contents") or call.args[1]
        # 1 text prompt + 3 image parts = 4 total
        assert len(parts_passed) == 4


# ---------------------------------------------------------------------------
# _plan_outfits_sync
# ---------------------------------------------------------------------------

VALID_PLANS_JSON = json.dumps([
    {
        "name": "Weekend Casual",
        "items_used": ["Item 1: white tee"],
        "styling_notes": "Tuck in.",
        "image_prompt": "White tee tucked into slim navy chinos, white sneakers.",
    }
    for _ in range(NUM_OUTFITS)
])


class TestPlanOutfits:
    CONSTRAINTS = {
        "style": "casual", "weather": "mild",
        "time_of_day": "afternoon", "occasion": "everyday", "notes": "",
    }

    def test_parses_valid_json(self):
        client = MagicMock()
        client.models.generate_content.return_value = _text_response(VALID_PLANS_JSON)

        result = _plan_outfits_sync(
            client, b"\xff\xd8", "image/jpeg", "Item 1: white tee", self.CONSTRAINTS
        )

        assert isinstance(result, list)
        assert len(result) == NUM_OUTFITS
        assert result[0]["name"] == "Weekend Casual"

    def test_strips_markdown_code_fence(self):
        wrapped = f"```json\n{VALID_PLANS_JSON}\n```"
        client = MagicMock()
        client.models.generate_content.return_value = _text_response(wrapped)

        result = _plan_outfits_sync(
            client, b"\xff\xd8", "image/jpeg", "desc", self.CONSTRAINTS
        )
        assert isinstance(result, list)

    def test_strips_plain_code_fence(self):
        wrapped = f"```\n{VALID_PLANS_JSON}\n```"
        client = MagicMock()
        client.models.generate_content.return_value = _text_response(wrapped)

        result = _plan_outfits_sync(
            client, b"\xff\xd8", "image/jpeg", "desc", self.CONSTRAINTS
        )
        assert isinstance(result, list)

    def test_raises_on_invalid_json(self):
        client = MagicMock()
        client.models.generate_content.return_value = _text_response("not valid json at all")

        with pytest.raises(Exception):  # json.JSONDecodeError
            _plan_outfits_sync(
                client, b"\xff\xd8", "image/jpeg", "desc", self.CONSTRAINTS
            )

    def test_notes_included_in_prompt_when_provided(self):
        client = MagicMock()
        client.models.generate_content.return_value = _text_response(VALID_PLANS_JSON)
        constraints = {**self.CONSTRAINTS, "notes": "no shorts"}

        _plan_outfits_sync(client, b"\x00", "image/jpeg", "desc", constraints)

        call = client.models.generate_content.call_args
        parts = call.kwargs.get("contents") or call.args[1]
        # Find the text part (from_text returns a Part with .text)
        text_parts = [p for p in parts if getattr(p, "text", None)]
        assert text_parts, "No text part found in generate_content call"
        combined = " ".join(p.text for p in text_parts)
        assert "no shorts" in combined

    def test_truncates_to_num_outfits(self):
        extra_plans = json.dumps([
            {"name": f"Outfit {i}", "items_used": [], "styling_notes": "", "image_prompt": "x"}
            for i in range(NUM_OUTFITS + 5)
        ])
        client = MagicMock()
        client.models.generate_content.return_value = _text_response(extra_plans)

        result = _plan_outfits_sync(
            client, b"\xff\xd8", "image/jpeg", "desc", self.CONSTRAINTS
        )
        assert len(result) == NUM_OUTFITS


# ---------------------------------------------------------------------------
# _generate_single_image_sync
# ---------------------------------------------------------------------------

SAMPLE_PLAN = {
    "name": "Smart Casual Friday",
    "items_used": ["Item 1: grey chinos"],
    "styling_notes": "Roll the cuffs.",
    "image_prompt": "Grey chinos with a navy polo.",
}

CONSTRAINTS = {"style": "casual", "weather": "mild", "occasion": "work"}
PERSON_IMG = b"\xff\xd8\xff\xe0"  # minimal JPEG header bytes
PERSON_MIME = "image/jpeg"


class TestGenerateSingleImage:
    def test_extracts_image_data_from_response(self):
        client = MagicMock()
        client.models.generate_content.return_value = _image_response("aGVsbG8=", "image/png")

        result = _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 0, PERSON_IMG, PERSON_MIME)

        assert result["has_image"] is True
        assert result["image_data"] == "aGVsbG8="
        assert result["image_mime"] == "image/png"
        assert result["error"] is None

    def test_returns_plan_metadata(self):
        client = MagicMock()
        client.models.generate_content.return_value = _image_response()

        result = _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 0, PERSON_IMG, PERSON_MIME)

        assert result["name"] == "Smart Casual Friday"
        assert result["index"] == 1
        assert result["items_used"] == ["Item 1: grey chinos"]
        assert result["styling_notes"] == "Roll the cuffs."

    def test_handles_api_exception_gracefully(self):
        client = MagicMock()
        client.models.generate_content.side_effect = Exception("quota exceeded")

        result = _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 2, PERSON_IMG, PERSON_MIME)

        assert result["has_image"] is False
        assert result["image_data"] is None
        assert "quota exceeded" in result["error"]
        assert result["index"] == 3  # 0-based index + 1

    def test_index_sets_outfit_number(self):
        client = MagicMock()
        client.models.generate_content.return_value = _image_response()

        result = _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 1, PERSON_IMG, PERSON_MIME)
        assert result["index"] == 2

    def test_uses_image_gen_model(self):
        from services.gemini import IMAGE_GEN_MODEL
        client = MagicMock()
        client.models.generate_content.return_value = _image_response()

        _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 0, PERSON_IMG, PERSON_MIME)

        call = client.models.generate_content.call_args
        model_used = call.kwargs.get("model") or call.args[0]
        assert model_used == IMAGE_GEN_MODEL

    def test_person_image_included_in_request(self):
        """Person photo must be sent to the model, not just a text prompt."""
        client = MagicMock()
        client.models.generate_content.return_value = _image_response()

        _generate_single_image_sync(client, SAMPLE_PLAN, CONSTRAINTS, 0, PERSON_IMG, PERSON_MIME)

        call = client.models.generate_content.call_args
        contents = call.kwargs.get("contents") or call.args[1]
        # Should be a list with an image part and a text part
        assert isinstance(contents, list)
        assert len(contents) == 2
        # First part should carry the person's image bytes
        img_part = contents[0]
        assert img_part.inline_data is not None
        assert img_part.inline_data.data == PERSON_IMG


# ---------------------------------------------------------------------------
# generate_outfit_visualizations (async orchestrator)
# ---------------------------------------------------------------------------

class TestGenerateOutfitVisualizations:
    CLOTHING = [{"data": b"\xff\xd8", "content_type": "image/jpeg", "filename": "shirt.jpg"}]
    CONSTRAINTS = {
        "style": "casual", "weather": "mild",
        "time_of_day": "afternoon", "occasion": "everyday", "notes": "",
    }

    @pytest.mark.asyncio
    async def test_returns_list_of_num_outfits(self):
        plans = [
            {"name": f"Look {i}", "items_used": [], "styling_notes": "", "image_prompt": ""}
            for i in range(NUM_OUTFITS)
        ]

        with patch("services.gemini._client") as mock_client_factory, \
             patch("services.gemini._analyze_garments_sync", return_value="desc"), \
             patch("services.gemini._plan_outfits_sync", return_value=plans), \
             patch("services.gemini._generate_single_image_sync",
                   side_effect=lambda c, plan, con, i, pd, pc: {
                       "index": i + 1, "name": plan["name"], "items_used": [],
                       "styling_notes": "", "image_data": "abc", "image_mime": "image/png",
                       "has_image": True, "caption": "", "error": None,
                   }):

            result = await generate_outfit_visualizations(
                b"\xff\xd8", "image/jpeg", self.CLOTHING, self.CONSTRAINTS
            )

        assert len(result) == NUM_OUTFITS

    @pytest.mark.asyncio
    async def test_raises_without_api_key(self):
        import os
        original = os.environ.pop("GEMINI_API_KEY", None)
        try:
            with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
                await generate_outfit_visualizations(
                    b"\xff\xd8", "image/jpeg", self.CLOTHING, self.CONSTRAINTS
                )
        finally:
            if original:
                os.environ["GEMINI_API_KEY"] = original
            else:
                os.environ["GEMINI_API_KEY"] = "test-key-not-real"

    @pytest.mark.asyncio
    async def test_all_three_images_generated_in_parallel(self):
        """Verify asyncio.gather is used: all three image tasks should run."""
        call_indices = []
        plans = [
            {"name": f"Look {i}", "items_used": [], "styling_notes": "", "image_prompt": ""}
            for i in range(NUM_OUTFITS)
        ]

        def fake_gen_image(client, plan, constraints, index, person_image_data, person_content_type):
            call_indices.append(index)
            return {
                "index": index + 1, "name": plan["name"], "items_used": [],
                "styling_notes": "", "image_data": None, "image_mime": None,
                "has_image": False, "caption": "", "error": None,
            }

        with patch("services.gemini._client"), \
             patch("services.gemini._analyze_garments_sync", return_value="desc"), \
             patch("services.gemini._plan_outfits_sync", return_value=plans), \
             patch("services.gemini._generate_single_image_sync", side_effect=fake_gen_image):

            result = await generate_outfit_visualizations(
                b"\xff\xd8", "image/jpeg", self.CLOTHING, self.CONSTRAINTS
            )

        assert sorted(call_indices) == list(range(NUM_OUTFITS))
        assert len(result) == NUM_OUTFITS
