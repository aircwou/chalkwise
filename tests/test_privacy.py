"""HTTP contract tests for the isolated feedback action and consent boundary."""

import sys, unittest, json
from pathlib import Path
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))
import index
from core import checks, ai
from core.db import professor
from core.errors import FriendlyError


class PrivacyTests(unittest.TestCase):
    def setUp(self):
        index.app.dependency_overrides[professor] = lambda: MagicMock()
        self.addCleanup(index.app.dependency_overrides.clear)
        for m in [
            patch.object(index, "db"),
            patch.object(index, "settings", return_value={"rule": "", "mandatory": ""}),
            patch.object(index.control, "execute"),
        ]:
            self.execute = m.start()
            self.addCleanup(m.stop)
        self.client = TestClient(index.app, raise_server_exceptions=False)
        self.addCleanup(self.client.close)

    def send(self, ack, tool="feedback"):
        return self.client.post(
            "/api/generate",
            json={
                "version": 1,
                "tool": tool,
                "inputs": {"student_draft": "PRIVATE TEXT"},
                "draft_privacy_acknowledged": ack,
            },
        )

    def test_ack(self):
        for bad in ("true", 1, None, {}):
            self.assertEqual(self.send(bad).status_code, 422)
        self.assertEqual(self.send(False).json()["code"], "draft_privacy_required")
        self.assertEqual(self.send(True, "rubric").status_code, 422)
        self.execute.assert_not_called()

    def test_isolated_feedback(self):
        self.execute.return_value = ai.Result(
            {"text": "Review quotations"}, "gemini", "mock"
        )
        r = self.send(True)
        self.assertEqual(r.json(), {"text": "Review quotations"})
        self.assertIn("PRIVATE TEXT", self.execute.call_args.args[4])
        self.assertNotIn("PRIVATE TEXT", r.text)

    def test_logs(self):
        self.execute.side_effect = RuntimeError("PRIVATE TEXT")
        with self.assertLogs("chalkwise", level="INFO") as logs:
            self.send("PRIVATE TEXT")
            self.assertEqual(self.send(True).status_code, 500)
        self.assertNotIn("PRIVATE TEXT", str(logs.output))

    def test_upload(self):
        r = self.client.post(
            "/api/extract-text",
            files={"file": ("test.txt", b"An uploaded private text.")},
        )
        self.assertEqual(r.json()["text"], "An uploaded private text.")
        self.execute.assert_not_called()

    def test_save(self):
        d = dict(
            title="Title",
            tool="assignment",
            inputs={"student_draft": "PRIVATE TEXT"},
            sections=[dict(id="brief", kind="text", content="Any")],
        )
        self.assertNotIn("PRIVATE TEXT", json.dumps(checks.clean(d)))
        for field in ["draft_feedback", "student_draft"]:
            d["sections"][0]["id"] = field
            with self.assertRaises(FriendlyError):
                checks.clean(d)

    def test_export_long_word(self):
        from zipfile import ZipFile
        import io

        sections = [
            dict(
                id="brief", title="Brief", kind="text", content="A paragraph.\n\n" * 200
            ),
            dict(id="questions", title="Private", kind="text", content="SECRET"),
            dict(id="unknown", kind="text", content="SECRET"),
            dict(
                id="rubric",
                kind="rubric",
                title="Scoring",
                rubric=dict(
                    criteria=[
                        dict(
                            name="Row " + str(i),
                            excellent="Yes",
                            good="Almost",
                            needs_work="No",
                            points="5",
                        )
                        for i in range(40)
                    ]
                ),
            ),
        ]
        r = self.client.post(
            "/api/export-docx", json=dict(title="Draft", sections=sections)
        )
        self.assertEqual(r.status_code, 200)
        xml = ZipFile(io.BytesIO(r.content)).read("word/document.xml")
        self.assertIn(b"Row 39", xml)
        self.assertIn(b"tblHeader", xml)
        self.assertNotIn(b"SECRET", xml)
