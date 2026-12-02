import base64
import json
from pathlib import Path
import socket
import tempfile
from threading import Thread
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from fastapi import FastAPI
import uvicorn

from app.routers import evaluation


PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1cAAAAASUVORK5CYII="
)
SCREENSHOT = "data:image/png;base64," + base64.b64encode(PNG).decode()
CAPTURED_AT = "2026-12-02T09:30:00.123+00:00"


class JsonResponse:
    def __init__(self, response):
        self.status_code = response.status
        self.text = response.read().decode()

    def json(self):
        return json.loads(self.text)


class JsonClient:
    def __init__(self, base_url):
        self.base_url = base_url

    def request(self, method, path, payload=None):
        request = Request(
            self.base_url + path,
            method=method,
            data=json.dumps(payload).encode() if payload is not None else None,
            headers={"Content-Type": "application/json"},
        )
        try:
            response = urlopen(request, timeout=5)
        except HTTPError as error:
            response = error
        with response:
            return JsonResponse(response)

    def get(self, path):
        return self.request("GET", path)

    def post(self, path, json):
        return self.request("POST", path, json)


class MicroEntriesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(evaluation.router)
        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        cls.addClassCleanup(listener.close)
        cls.server = uvicorn.Server(uvicorn.Config(app, log_level="critical"))
        thread = Thread(target=cls.server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()

        def stop_server():
            cls.server.should_exit = True
            thread.join(timeout=5)

        cls.addClassCleanup(stop_server)
        deadline = time.monotonic() + 30
        while not cls.server.started and thread.is_alive() and time.monotonic() < deadline:
            time.sleep(0.01)
        if not cls.server.started:
            raise RuntimeError("The micro-entry test API did not start.")
        cls.client = JsonClient(f"http://127.0.0.1:{listener.getsockname()[1]}")

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        directory_patch = patch.object(evaluation, "MICRO_ENTRY_DATA_DIR", self.root)
        directory_patch.start()
        self.addCleanup(directory_patch.stop)

    def payload(self, **overrides):
        return {
            "participant_id": "P-test",
            "screenshot_data_url": SCREENSHOT,
            "screenshot_captured_at": CAPTURED_AT,
            "pattern": "A cluster shares exhibition locations.",
            "views": ["2D embedding map"],
            "explanation": "The recorded locations help explain the cluster.",
            "context": {"application_mode": "overview", "embedding_model": "rotate"},
            **overrides,
        }

    def files(self):
        return sorted(path for path in self.root.rglob("*") if path.is_file())

    def saved_version(self, version=1):
        return json.loads(
            (self.root / "P-test" / "entries" / "ME-001" / f"v{version:03d}.json").read_text()
        )

    def test_listing_without_saving_creates_no_files(self):
        response = self.client.get("/evaluation/micro-entries?participant_id=P-test")
        self.assertEqual(response.json(), [])
        self.assertEqual(self.files(), [])

    def test_save_preserves_the_original_screenshot_time_and_context(self):
        response = self.client.post("/evaluation/micro-entries", json=self.payload())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["entry_id"], "ME-001")
        saved = self.saved_version()
        self.assertEqual(saved["screenshot_file"], "captures/P-test_ME-001_v001.png")
        screenshot = self.root / "P-test" / saved["screenshot_file"]
        self.assertEqual(screenshot.read_bytes(), PNG)
        self.assertEqual(saved["screenshot_captured_at"], CAPTURED_AT)
        self.assertNotEqual(saved["saved_at"], saved["screenshot_captured_at"])
        self.assertEqual(saved["screenshot_scope"], "application_viewport_before_form")
        self.assertEqual(saved["context"], self.payload()["context"])
        self.assertEqual(len(self.files()), 2)

    def test_revision_keeps_both_versions_and_their_screenshots(self):
        first = self.client.post("/evaluation/micro-entries", json=self.payload()).json()
        response = self.client.post("/evaluation/micro-entries", json=self.payload(
            entry_id=first["entry_id"], pattern="A revised observation.",
            screenshot_captured_at="2026-12-02T09:35:00.456Z",
        ))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["version_count"], 2)
        self.assertNotEqual(first["capture_id"], response.json()["capture_id"])
        self.assertEqual(self.saved_version(1)["pattern"], self.payload()["pattern"])
        self.assertEqual(self.saved_version(2)["screenshot_captured_at"], "2026-12-02T09:35:00.456+00:00")
        self.assertEqual(self.saved_version(2)["screenshot_file"], "captures/P-test_ME-001_v002.png")
        self.assertEqual(len(self.files()), 4)
        entries = self.client.get("/evaluation/micro-entries?participant_id=P-test").json()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["pattern"], "A revised observation.")

    def test_screenshot_names_distinguish_entries_and_participants(self):
        self.client.post("/evaluation/micro-entries", json=self.payload())
        response = self.client.post("/evaluation/micro-entries", json=self.payload())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["entry_id"], "ME-002")
        response = self.client.post("/evaluation/micro-entries", json=self.payload(participant_id="P02"))
        self.assertEqual(response.status_code, 200, response.text)
        expected = [
            "P-test/captures/P-test_ME-001_v001.png",
            "P-test/captures/P-test_ME-002_v001.png",
            "P02/captures/P02_ME-001_v001.png",
        ]
        for path in expected:
            self.assertEqual((self.root / path).read_bytes(), PNG)
        self.assertEqual(len(self.files()), 6)

    def test_invalid_requests_never_persist_screenshots(self):
        cases = [
            {"pattern": " "}, {"views": []}, {"explanation": ""},
            {"screenshot_data_url": "data:image/png;base64,invalid!"},
            {"screenshot_captured_at": None},
            {"screenshot_captured_at": "2026-12-02T09:30:00"},
            {"capture_id": "a" * 32},
            {"screenshot_data_url": None},
            {"entry_id": "../../escape"}, {"participant_id": "../escape"},
        ]
        for overrides in cases:
            with self.subTest(overrides=overrides):
                response = self.client.post("/evaluation/micro-entries", json=self.payload(**overrides))
                self.assertEqual(response.status_code, 422, response.text)
                self.assertEqual(self.files(), [])

    def test_oversized_screenshot_is_rejected_without_writing(self):
        with patch.object(evaluation, "MAX_SCREENSHOT_BYTES", len(PNG) - 1):
            response = self.client.post("/evaluation/micro-entries", json=self.payload())
        self.assertEqual(response.status_code, 413)
        self.assertEqual(self.files(), [])

    def test_failed_save_removes_new_capture_and_can_be_retried(self):
        with patch.object(evaluation, "_write_json", side_effect=OSError("Disk write failed")):
            response = self.client.post("/evaluation/micro-entries", json=self.payload())
        self.assertEqual(response.status_code, 500)
        self.assertEqual(self.files(), [])
        response = self.client.post("/evaluation/micro-entries", json=self.payload())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["entry_id"], "ME-001")
        self.assertEqual(len(self.files()), 2)

    def test_failed_revision_preserves_existing_materials(self):
        self.client.post("/evaluation/micro-entries", json=self.payload())
        original_files = {path: path.read_bytes() for path in self.files()}
        with patch.object(evaluation, "_write_json", side_effect=OSError("Disk write failed")):
            response = self.client.post("/evaluation/micro-entries", json=self.payload(entry_id="ME-001"))
        self.assertEqual(response.status_code, 500)
        self.assertEqual({path: path.read_bytes() for path in self.files()}, original_files)

    def test_existing_capture_api_remains_compatible(self):
        capture = self.client.post("/evaluation/micro-entry-captures", json={
            "participant_id": "P-test", "screenshot_data_url": SCREENSHOT,
        })
        self.assertEqual(capture.status_code, 200)
        payload = self.payload(capture_id=capture.json()["capture_id"])
        del payload["screenshot_data_url"]
        del payload["screenshot_captured_at"]
        response = self.client.post("/evaluation/micro-entries", json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.saved_version()["screenshot_scope"], "legacy_capture")


if __name__ == "__main__":
    unittest.main()
