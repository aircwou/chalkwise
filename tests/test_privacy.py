"""Exercise actual HTTP routes; all providers and Supabase traffic are mocked."""

import copy
import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import httpx
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))
import index
from core import ai, prompts, supabase


def rubric_reply():
    return {
        "title": "Course rubric",
        "criteria": [{"name": f"Criterion {i}", "excellent": "Specific and supported", "good": "Mostly supported", "needs_work": "Needs evidence", "points": 25} for i in range(4)],
        "total": "100 points",
        "feedback_bank": "Useful feedback bank with placeholders. " * 5,
        "draft_feedback": "Specific feedback about the submitted draft. " * 5,
    }


class PrivacyTests(unittest.TestCase):
    def setUp(self):
        self.inputs = {"course": "BUS 101", "assignment_text": "Explain the evidence for your argument.", "scale": "100"}
        self.provider = Mock(return_value=json.dumps(rubric_reply()))
        self.persistence = Mock(side_effect=lambda method, url, **kwargs: httpx.Response(201, json=[{"id": "00000000-0000-0000-0000-000000000001", **kwargs["json"]}]))
        patches = [
            patch.dict(os.environ, {"GEMINI_API_KEY": "server-test-key", "GROQ_API_KEY": "", "PROVIDER_ORDER": "gemini", "GEMINI_MODELS": "test-model"}),
            patch.object(supabase, "verify_user", return_value=supabase.User("user-id", "test@example.invalid", "token")),
            patch.object(supabase, "usage_today", return_value=0),
            patch.object(supabase, "record_generation"),
            patch.object(supabase.httpx, "request", self.persistence),
            patch.dict(ai.CALLERS, {"gemini": self.provider, "groq": self.provider}),
            # Fail closed if a test accidentally reaches real provider/Supabase HTTP.
            patch.object(httpx, "get", side_effect=AssertionError("unexpected network GET")),
            patch.object(httpx, "post", side_effect=AssertionError("unexpected network POST")),
        ]
        for mock in patches:
            mock.start()
            self.addCleanup(mock.stop)
        self.client = TestClient(index.app, raise_server_exceptions=False)
        self.addCleanup(self.client.close)

    def generate(self, draft=None, **kwargs):
        inputs = dict(self.inputs)
        if draft is not None:
            inputs["student_draft"] = draft
        return self.client.post("/api/generate", json={"tool": "rubric", "inputs": inputs, **kwargs})

    def test_nonempty_draft_requires_explicit_acknowledgment_before_any_provider(self):
        for draft in ("Student essay", "  Student essay  ", "\0Student essay"):
            with self.subTest(draft=draft):
                response = self.generate(draft)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["code"], "draft_privacy_required")
                for text in ("configured", "may be retained", "uploads", "identifying or confidential", "fallback"):
                    self.assertIn(text, response.json()["error"])
        self.provider.assert_not_called()
        supabase.usage_today.assert_not_called()
        supabase.record_generation.assert_not_called()

    def test_provider_outage_returns_specific_error_without_saving(self):
        self.provider.side_effect = ai.ProviderError("unavailable", "PRIVATE PROVIDER RESPONSE")
        response = self.generate()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["code"], "ai_unavailable")
        self.assertNotIn("PRIVATE", response.text)
        self.persistence.assert_not_called()
        supabase.record_generation.assert_not_called()

    def test_acknowledgment_must_be_a_boolean_not_truthy_input(self):
        for value in ("true", "false", 1, {}, None):
            with self.subTest(value=value):
                self.assertEqual(self.generate("private draft", draft_privacy_acknowledged=value).status_code, 422)
        self.assertEqual(self.generate("private draft", draft_privacy_acknowledged=False).status_code, 400)
        self.provider.assert_not_called()

    def test_acknowledged_draft_reaches_provider_and_keeps_feedback(self):
        response = self.generate("An essay with supporting evidence.", draft_privacy_acknowledged=True)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("An essay with supporting evidence.", self.provider.call_args.args[3])
        self.assertNotIn("draft_privacy_acknowledged", self.provider.call_args.args[3])
        self.assertIn("draft_feedback", self.provider.call_args.kwargs["response_schema"]["required"])
        self.assertEqual([s["id"] for s in response.json()["sections"]], ["rubric", "feedback_bank", "draft_feedback"])
        supabase.record_generation.assert_called_once()
        self.persistence.assert_not_called()

    def test_empty_drafts_need_no_acknowledgment_or_draft_feedback(self):
        for draft in (None, "", " \n\t ", " \0 "):
            with self.subTest(draft=draft):
                response = self.generate(draft)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()["sections"]), 2)
                self.assertNotIn("<<<DRAFT", self.provider.call_args.args[3])
                self.assertNotIn("draft_feedback", self.provider.call_args.kwargs["response_schema"]["properties"])

    def test_uploaded_text_uses_same_gate_and_extraction_does_not_call_provider(self):
        response = self.client.post("/api/extract-text", files={"file": ("draft.txt", b"Uploaded student essay.", "text/plain")})
        self.assertEqual(response.status_code, 200, response.text)
        self.provider.assert_not_called()
        self.persistence.assert_not_called()
        draft = response.json()["text"]
        self.assertEqual(self.generate(draft).status_code, 400)
        self.provider.assert_not_called()
        self.assertEqual(self.generate(draft, draft_privacy_acknowledged=True).status_code, 200)
        self.assertIn(draft, self.provider.call_args.args[3])

    def test_save_drops_raw_draft_but_preserves_generated_sections_and_other_inputs(self):
        inputs = {**self.inputs, "student_draft": "PRIVATE RAW DRAFT", "draft_privacy_acknowledged": True}
        plan = prompts.plan_rubric(inputs)
        sections = plan.to_sections(plan.validate(rubric_reply()))
        original = copy.deepcopy(inputs)
        response = self.client.post("/api/materials", json={"title": "Rubric", "course_name": "BUS 101", "tool": "rubric", "inputs": inputs, "sections": sections})
        self.assertEqual(response.status_code, 200, response.text)
        record = self.persistence.call_args.kwargs["json"]
        self.assertEqual(record["inputs"], self.inputs)
        self.assertEqual(record["sections"], sections)
        self.assertEqual(record["sections"][-1]["id"], "draft_feedback")
        self.assertNotIn("PRIVATE RAW DRAFT", response.text)
        self.assertEqual(inputs, original)
        self.provider.assert_not_called()

    def test_save_without_inputs_still_works(self):
        response = self.client.post("/api/materials", json={"title": "Policy", "course_name": "Course", "tool": "policy", "sections": [{"id": "policy", "title": "Policy", "kind": "text", "content": "Saved policy"}]})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.persistence.call_args.kwargs["json"]["inputs"], {})

    def test_edit_rename_and_move_keep_sections_and_do_not_accept_raw_inputs(self):
        response = self.client.patch("/api/materials/00000000-0000-0000-0000-000000000001", json={"title": "Updated", "course_name": "New course", "sections": [{"id": "feedback", "title": "Feedback", "kind": "text", "content": "Edited feedback"}], "inputs": {"student_draft": "PRIVATE"}})
        self.assertEqual(response.status_code, 200, response.text)
        changes = self.persistence.call_args.kwargs["json"]
        self.assertEqual(changes["title"], "Updated")
        self.assertEqual(changes["course_name"], "New course")
        self.assertEqual(changes["sections"][0]["content"], "Edited feedback")
        self.assertNotIn("inputs", changes)

    def test_validation_logs_do_not_include_rejected_draft_or_key(self):
        with self.assertLogs("chalkwise", level="INFO") as logs:
            self.generate("PRIVATE DRAFT", draft_privacy_acknowledged="PRIVATE DRAFT")
            self.client.post("/api/check-key", json={"provider": "gemini", "key": "SECRET" * 100})
        self.assertNotIn("PRIVATE DRAFT", " ".join(logs.output))
        self.assertNotIn("SECRET", " ".join(logs.output))

    def test_unexpected_error_logs_do_not_include_provider_text(self):
        self.provider.side_effect = RuntimeError("PRIVATE DRAFT")
        with self.assertLogs("chalkwise", level="ERROR") as logs:
            response = self.generate("PRIVATE DRAFT", draft_privacy_acknowledged=True)
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("PRIVATE DRAFT", " ".join(logs.output))

    def test_missing_draft_feedback_triggers_fallback(self):
        missing = rubric_reply()
        missing.pop("draft_feedback")
        self.provider.side_effect = [json.dumps(missing), json.dumps(rubric_reply())]
        with patch.dict(os.environ, {"GEMINI_MODELS": "first,second"}):
            response = self.generate("Student essay", draft_privacy_acknowledged=True)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["meta"]["attempts"], 2)

    def test_key_check_uses_only_selected_provider_and_fixed_prompt(self):
        self.provider.return_value = '{"ok":true}'
        response = self.client.post("/api/check-key", json={"provider": "groq", "key": "user-test-key"})
        # Explicit checks work even when generation's PROVIDER_ORDER excludes Groq.
        self.assertEqual(response.status_code, 200, response.text)
        self.provider.assert_called_once()
        self.assertEqual(self.provider.call_args.args[0], "user-test-key")
        self.assertEqual(self.provider.call_args.args[3], 'Reply with {"ok": true}')
        supabase.record_generation.assert_not_called()

    def test_all_four_tools_preserve_section_contracts_with_one_provider_call(self):
        cases = [
            ("assignment", {"course": "BUS 101", "assignment_text": "Assignment", "goal": "verify"},
             {"title": "Assignment", "brief": "Brief " * 150, "checklist": "Checklist " * 80, "questions": "Question " * 80}, 3),
            ("rubric", self.inputs, rubric_reply(), 2),
            ("policy", {"course": "BUS 101", "level": "3", "tone": "supportive"},
             {"title": "Policy", "policy": "Policy " * 100, "disclosure": "Disclosure " * 40, "script": "Script " * 80}, 3),
            ("prep", {"course": "BUS 101", "topic_text": "Topic", "class_length": "75"},
             {"title": "Prep", "hook": "Hook " * 80, "walk_in": "Walk in " * 80, "difficult": "Question " * 60}, 3),
        ]
        for tool, inputs, reply, count in cases:
            with self.subTest(tool=tool):
                self.provider.reset_mock()
                self.provider.return_value = json.dumps(reply)
                response = self.client.post("/api/generate", json={"tool": tool, "inputs": inputs})
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()["sections"]), count)
                self.assertEqual(response.json()["course_name"], "BUS 101")
                self.provider.assert_called_once()


if __name__ == "__main__":
    unittest.main()
