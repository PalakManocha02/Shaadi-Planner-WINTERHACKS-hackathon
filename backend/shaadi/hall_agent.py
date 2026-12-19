"""Draft a hall layout from photos with Strands Agents and Amazon Nova on Bedrock.

The model only describes what it sees. Code clamps every number to the
editor's limits, and the planner reviews the draft before any wedding uses
it. Photos are read once and never stored.
"""
from __future__ import annotations

import base64
import logging
from typing import Literal

from pydantic import BaseModel, Field

from .agent import MODEL_ID, REGION
from .hall import LIMITS, MAX_TABLES

log = logging.getLogger(__name__)

MAX_PHOTOS = 4
MAX_PHOTO_BYTES = 1_500_000
Side = Literal["left", "right", "back", "unknown"]


class HallReading(BaseModel):
    visible_tables: int = Field(description="Count of round tables you can actually see, including partly hidden ones")
    rows: int = Field(description="Rows of tables counted from the stage or screen to the back wall")
    columns: int = Field(description="Tables in a row, left to right when facing the stage")
    seats_per_table: int = Field(description="Chairs around one table")
    stage_seen: bool = Field(description="A stage, screen or mandap is visible")
    entrance_side: Side = Field(description="Wall with the doors, facing the stage. 'unknown' if no door is visible")
    food_side: Side = Field(description="Wall with buffet counters. 'unknown' if no buffet is visible")
    dance_floor_seen: bool = Field(description="An open dance floor is visible")
    notes: list[str] = Field(description="Short facts about what is visible, one per item")


SYSTEM = """You read photos of an event hall for a wedding seating planner.
Imagine standing at the back of the room facing the stage (or screen). First
count the round tables you can see, one by one. Then arrange that count as a
grid of rows (front to back) and columns (left to right): rows x columns should
be close to the count. Do not invent tables beyond the visible room.
Only report a door, buffet counter or dance floor if you can actually see it;
otherwise answer 'unknown' or false. Never guess. Keep notes short and factual."""


def _clamp(value: int, key: str) -> int:
    low, high = LIMITS[key]
    return max(low, min(high, int(value)))


def _ask(photos: list[bytes]) -> HallReading:
    from botocore.config import Config
    from strands import Agent
    from strands.models import BedrockModel

    model = BedrockModel(
        model_id=MODEL_ID, region_name=REGION, temperature=0, max_tokens=800,
        boto_client_config=Config(connect_timeout=3, read_timeout=25,
                                  retries={"max_attempts": 2, "mode": "standard"}),
    )
    agent = Agent(model=model, system_prompt=SYSTEM, callback_handler=None)
    content = [{"text": f"{len(photos)} photo(s) of the same hall. Draft its table layout."}]
    content += [{"image": {"format": "jpeg", "source": {"bytes": p}}} for p in photos]
    return agent(content, structured_output_model=HallReading).structured_output


def decode_photos(raw: object) -> tuple[list[bytes] | None, str | None]:
    if not isinstance(raw, list) or not raw:
        return None, "Add at least one photo of the hall."
    if len(raw) > MAX_PHOTOS:
        return None, f"Add up to {MAX_PHOTOS} photos."
    photos = []
    for item in raw:
        if not isinstance(item, str):
            return None, "Photos must be JPEG images."
        try:
            data = base64.b64decode(item.split(",", 1)[-1], validate=True)
        except ValueError:
            return None, "Photos must be JPEG images."
        if not data.startswith(b"\xff\xd8") or len(data) > MAX_PHOTO_BYTES:
            return None, "Photos must be JPEG images under 1.5 MB."
        photos.append(data)
    return photos, None


def draft_from_reading(r: HallReading) -> dict:
    rows, cols = _clamp(r.rows, "rows"), _clamp(r.columns, "columns")
    while rows * cols > MAX_TABLES:
        rows -= 1
    unsure = [k for k, side in (("entrance", r.entrance_side), ("food", r.food_side)) if side == "unknown"]
    entrance = r.entrance_side if r.entrance_side != "unknown" else "left"
    food = r.food_side if r.food_side not in ("unknown", entrance) else ("right" if entrance != "right" else "left")
    if r.food_side == entrance and r.food_side != "unknown":
        unsure.append("food")
    return {
        "hall": {"rows": rows, "columns": cols, "seats_per_table": _clamp(r.seats_per_table, "seats_per_table"),
                 "entrance": entrance, "food": food, "dance_floor": True},
        "seen": {"stage": r.stage_seen, "dance_floor": r.dance_floor_seen},
        "unsure": unsure,
        "visible_tables": max(0, int(r.visible_tables)),
        "notes": [n.strip() for n in r.notes if n.strip()][:6],
    }


def read_hall_photos(photos: list[bytes]) -> dict:
    """Draft a hall from photos. Returns {'hall', 'seen', 'unsure', 'notes'} or {'error'}."""
    try:
        return draft_from_reading(_ask(photos)) | {"reader": "bedrock"}
    except Exception:  # noqa: BLE001 - the planner can always describe the hall by hand
        log.exception("Hall photo reading failed")
        return {"error": "The photos couldn't be read just now. Describe the hall below instead."}
