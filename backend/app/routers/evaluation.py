import base64
import binascii
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator

from app.ml.utils import read_json
from app.model_artifacts import artifact_path, current_artifacts, input_path

router = APIRouter(prefix="/evaluation", tags=["Evaluation"])

MICRO_ENTRY_DATA_DIR = Path(
    os.getenv(
        "MICRO_ENTRY_DATA_DIR",
        str(Path(__file__).resolve().parents[2] / "data" / "micro_entries"),
    )
)
PARTICIPANT_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
ENTRY_ID_PATTERN = re.compile(r"^ME-\d{3,}$")
CAPTURE_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
SCREENSHOT_DATA_PATTERN = re.compile(
    r"^data:image/(?P<format>png|jpeg);base64,(?P<data>.+)$",
    re.DOTALL,
)
MAX_SCREENSHOT_BYTES = 12 * 1024 * 1024
_storage_lock = Lock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _safe_participant_id(participant_id: str) -> str:
    normalized = participant_id.strip()
    if not PARTICIPANT_ID_PATTERN.fullmatch(normalized):
        raise HTTPException(
            status_code=422,
            detail=(
                "Participant ID must contain 1-40 letters, numbers, "
                "hyphens, or underscores."
            ),
        )
    return normalized


def _participant_dir(participant_id: str) -> Path:
    safe_id = _safe_participant_id(participant_id)
    return MICRO_ENTRY_DATA_DIR / safe_id


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = path.with_suffix(f"{path.suffix}.tmp")
    temporary_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    temporary_path.replace(path)


def _decode_screenshot(data_url: str) -> tuple[bytes, str]:
    match = SCREENSHOT_DATA_PATTERN.fullmatch(data_url)
    if not match:
        raise HTTPException(
            status_code=422,
            detail="Screenshot must be a PNG or JPEG data URL.",
        )

    try:
        screenshot = base64.b64decode(
            match.group("data"),
            validate=True,
        )
    except (binascii.Error, ValueError) as error:
        raise HTTPException(
            status_code=422,
            detail="Screenshot data is not valid base64.",
        ) from error

    if not screenshot or len(screenshot) > MAX_SCREENSHOT_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Screenshot is empty or exceeds the 12 MB limit.",
        )

    extension = "jpg" if match.group("format") == "jpeg" else "png"
    return screenshot, extension


class ScreenshotCaptureRequest(BaseModel):
    participant_id: str
    screenshot_data_url: str


class ScreenshotCaptureResponse(BaseModel):
    capture_id: str
    captured_at: str


class MicroEntrySaveRequest(BaseModel):
    participant_id: str
    entry_id: str | None = None
    capture_id: str | None = None
    screenshot_data_url: str | None = None
    screenshot_captured_at: datetime | None = None
    pattern: str
    views: list[str]
    explanation: str
    context: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_capture(self):
        if (self.capture_id is None) == (self.screenshot_data_url is None):
            raise ValueError("Provide either a screenshot or an existing capture ID.")
        if self.screenshot_data_url is not None:
            if self.screenshot_captured_at is None or self.screenshot_captured_at.utcoffset() is None:
                raise ValueError("A screenshot requires its capture time with a timezone.")
        return self

    @field_validator("pattern", "explanation")
    @classmethod
    def validate_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field is required.")
        if len(normalized) > 10000:
            raise ValueError("Text must not exceed 10,000 characters.")
        return normalized

    @field_validator("views")
    @classmethod
    def validate_views(cls, value: list[str]) -> list[str]:
        normalized = list(dict.fromkeys(item.strip() for item in value if item.strip()))
        if not normalized:
            raise ValueError("Select at least one interface view.")
        return normalized


class MicroEntrySummary(BaseModel):
    entry_id: str
    version: int
    version_count: int
    created_at: str
    updated_at: str
    pattern: str
    views: list[str]
    explanation: str
    context: dict[str, Any]
    capture_id: str


def _read_entry_summary(entry_dir: Path) -> MicroEntrySummary | None:
    versions = sorted(entry_dir.glob("v*.json"))
    if not versions:
        return None

    try:
        latest = json.loads(versions[-1].read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None

    return MicroEntrySummary(
        entry_id=latest["entry_id"],
        version=int(latest["version"]),
        version_count=len(versions),
        created_at=latest["created_at"],
        updated_at=latest["saved_at"],
        pattern=latest["pattern"],
        views=latest["views"],
        explanation=latest["explanation"],
        context=latest.get("context", {}),
        capture_id=latest["capture_id"],
    )


@router.get("")
def get_evaluation():
    paths = {
        "snapshot": input_path("snapshot_summary.json"),
        "preparation": input_path("prepare_summary.json"),
        "training_final": artifact_path("training_final.json"),
        "embeddings": artifact_path("embedding_summary.json"),
        "clustering": artifact_path("hdbscan_summary.json"),
        "projection": artifact_path("projection_summary.json"),
        "group_evaluation": artifact_path("group_evaluation.json"),
    }
    response = {name: read_json(path) for name, path in paths.items() if path.exists()}
    if not response:
        raise HTTPException(status_code=404, detail="No evaluation artifacts found")
    response["embedding_model"] = current_artifacts().name
    return response


@router.post(
    "/micro-entry-captures",
    response_model=ScreenshotCaptureResponse,
)
def create_micro_entry_capture(
    request: ScreenshotCaptureRequest,
):
    participant_dir = _participant_dir(request.participant_id)
    screenshot, extension = _decode_screenshot(request.screenshot_data_url)

    capture_id = uuid4().hex
    captured_at = _utc_now()
    captures_dir = participant_dir / "captures"
    screenshot_path = captures_dir / f"{capture_id}.{extension}"

    with _storage_lock:
        captures_dir.mkdir(parents=True, exist_ok=True)
        screenshot_path.write_bytes(screenshot)

    return ScreenshotCaptureResponse(
        capture_id=capture_id,
        captured_at=captured_at,
    )


@router.get(
    "/micro-entries",
    response_model=list[MicroEntrySummary],
)
def list_micro_entries(
    participant_id: str = Query(min_length=1, max_length=40),
):
    entries_dir = _participant_dir(participant_id) / "entries"
    if not entries_dir.exists():
        return []

    entries = [
        summary
        for entry_dir in sorted(entries_dir.iterdir())
        if entry_dir.is_dir()
        for summary in [_read_entry_summary(entry_dir)]
        if summary is not None
    ]
    return entries


@router.post(
    "/micro-entries",
    response_model=MicroEntrySummary,
)
def save_micro_entry(
    request: MicroEntrySaveRequest,
):
    participant_dir = _participant_dir(request.participant_id)
    screenshot = None
    captures_dir = participant_dir / "captures"
    if request.screenshot_data_url is not None:
        screenshot, extension = _decode_screenshot(request.screenshot_data_url)
        capture_id = uuid4().hex
        screenshot_captured_at = request.screenshot_captured_at.astimezone(
            timezone.utc,
        ).isoformat(timespec="milliseconds")
    else:
        capture_id = request.capture_id
        if not CAPTURE_ID_PATTERN.fullmatch(capture_id):
            raise HTTPException(status_code=422, detail="Invalid screenshot capture ID.")

    with _storage_lock:
        if screenshot is None:
            capture_path = next(
                (path for extension in ("jpg", "png")
                 if (path := captures_dir / f"{capture_id}.{extension}").exists()),
                None,
            )
            if capture_path is None:
                raise HTTPException(
                    status_code=422,
                    detail="The screenshot capture could not be found.",
                )
            screenshot_captured_at = datetime.fromtimestamp(
                capture_path.stat().st_mtime,
                tz=timezone.utc,
            ).isoformat(timespec="milliseconds")

        if request.entry_id is None:
            entries_dir = participant_dir / "entries"
            existing_numbers = [
                int(match.group(1))
                for entry_dir in entries_dir.glob("ME-*")
                if (
                    match := re.fullmatch(
                        r"ME-(\d+)",
                        entry_dir.name,
                    )
                )
                and any(entry_dir.glob("v*.json"))
            ] if entries_dir.exists() else []
            entry_id = f"ME-{max(existing_numbers, default=0) + 1:03d}"
        else:
            if not ENTRY_ID_PATTERN.fullmatch(request.entry_id):
                raise HTTPException(status_code=422, detail="Invalid micro-entry ID.")
            entry_id = request.entry_id

        entry_dir = participant_dir / "entries" / entry_id
        existing_versions = sorted(entry_dir.glob("v*.json"))
        version = len(existing_versions) + 1
        if screenshot is not None:
            capture_path = captures_dir / f"{participant_dir.name}_{entry_id}_v{version:03d}.{extension}"
        created_at = _utc_now()
        if existing_versions:
            try:
                first_version = json.loads(
                    existing_versions[0].read_text(encoding="utf-8")
                )
                created_at = first_version.get("created_at", created_at)
            except (OSError, json.JSONDecodeError):
                pass

        saved_at = _utc_now()
        payload = {
            "participant_id": request.participant_id.strip(),
            "entry_id": entry_id,
            "version": version,
            "created_at": created_at,
            "saved_at": saved_at,
            "capture_id": capture_id,
            "screenshot_file": str(
                Path("captures") / capture_path.name
            ).replace("\\", "/"),
            "screenshot_captured_at": screenshot_captured_at,
            "screenshot_scope": (
                "application_viewport_before_form" if screenshot is not None
                else "legacy_capture"
            ),
            "pattern": request.pattern,
            "views": request.views,
            "explanation": request.explanation,
            "context": request.context,
        }
        try:
            if screenshot is not None:
                captures_dir.mkdir(parents=True, exist_ok=True)
                capture_path.write_bytes(screenshot)
            _write_json(entry_dir / f"v{version:03d}.json", payload)
        except OSError:
            if screenshot is not None:
                capture_path.unlink(missing_ok=True)
            raise

    return MicroEntrySummary(
        entry_id=entry_id,
        version=version,
        version_count=version,
        created_at=created_at,
        updated_at=saved_at,
        pattern=request.pattern,
        views=request.views,
        explanation=request.explanation,
        context=request.context,
        capture_id=capture_id,
    )
