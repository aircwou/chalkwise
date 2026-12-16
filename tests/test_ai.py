"""Provider adapters and fallback: no live network or credentials required."""

import json
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import httpx
import httpx2
from google.genai import errors

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))
from core import ai
from core.errors import FriendlyError


class AdapterTests(unittest.TestCase):
    def test_gemini_sends_explicit_response_schema(self):
        client = Mock()
        client.models.generate_content.return_value = SimpleNamespace(text='{"criteria":[]}')
        schema = {"type": "object", "required": ["criteria"], "properties": {"criteria": {"type": "array", "items": {"type": "string"}}}}
        with patch("google.genai.Client", return_value=client):
            ai.call_gemini("key", "gemini-3.5-flash", "system", "draft", 40, response_schema=schema)
        config = client.models.generate_content.call_args.kwargs["config"]
        self.assertEqual(config.response_json_schema, schema)
        self.assertEqual(config.response_mime_type, "application/json")

    def test_http_status_takes_precedence_over_echoed_prompt_words(self):
        self.assertEqual(ai._classify_status(401, "quota JSON draft"), "auth")
        self.assertEqual(ai._classify_status(404, "permission to use model"), "not_found")
        self.assertEqual(ai._classify_status(503, "quota"), "unavailable")

    def test_json_extraction_tolerates_wrappers_and_rejects_non_objects(self):
        for text in ('{"ok":true}', '```json\n{"ok":true}\n```', 'Here: {"ok":true} Done.'):
            self.assertEqual(ai.extract_json(text), {"ok": True})
        for text in (None, [], 5, "", "[]", "null", "{broken}"):
            with self.subTest(text=text), self.assertRaises(ai.ProviderError) as error:
                ai.extract_json(text)
            self.assertEqual(error.exception.kind, "bad_output")

    def test_groq_json_retry_shares_budget_and_keeps_prompt_and_generation_settings(self):
        sent = []

        def post(url, **kwargs):
            sent.append({**kwargs, "json": dict(kwargs["json"])})
            if len(sent) == 1:
                return httpx.Response(400, json={"error": {"code": "json_validate_failed"}})
            return httpx.Response(200, json={"choices": [{"message": {"content": '{"ok":true}'}}]})

        with patch.object(ai.httpx, "post", side_effect=post), patch.object(ai.time, "monotonic", side_effect=[100, 100, 125]):
            self.assertEqual(ai.call_groq("key", "openai/gpt-oss-120b", "system", "draft", 40), '{"ok":true}')
        self.assertEqual([x["timeout"] for x in sent], [40, 15])
        self.assertIn("response_format", sent[0]["json"])
        self.assertNotIn("response_format", sent[1]["json"])
        self.assertEqual(sent[0]["json"]["messages"], sent[1]["json"]["messages"])
        self.assertEqual(sent[1]["json"]["max_completion_tokens"], 8000)
        self.assertEqual(sent[1]["json"]["reasoning_effort"], "low")

    def test_groq_no_retry_after_budget_exhaustion(self):
        response = httpx.Response(400, json={"error": {"code": "json_validate_failed"}})
        with patch.object(ai.httpx, "post", return_value=response) as post, patch.object(ai.time, "monotonic", side_effect=[0, 0, 40]):
            with self.assertRaises(ai.ProviderError) as error:
                ai.call_groq("key", "model", "system", "draft", 40)
        self.assertEqual(error.exception.kind, "timeout")
        self.assertEqual(post.call_count, 1)

    def test_groq_unrelated_json_error_does_not_retry(self):
        response = httpx.Response(400, json={"error": {"message": "Context too long; prompt asks for JSON"}})
        with patch.object(ai.httpx, "post", return_value=response) as post:
            with self.assertRaises(ai.ProviderError):
                ai.call_groq("key", "model", "system", "draft", 40)
        self.assertEqual(post.call_count, 1)

    def test_groq_recognizes_unsupported_json_mode_only(self):
        self.assertTrue(ai._json_mode_rejected(httpx.Response(400, json={"error": {"message": "response_format is not supported"}})))
        for payload in ([], None, {"error": "JSON"}, {"error": {"message": "Invalid JSON request"}}):
            self.assertFalse(ai._json_mode_rejected(httpx.Response(400, json=payload)))

    def test_groq_malformed_response_is_bad_output(self):
        for payload in ({}, {"choices": []}, {"choices": [{"message": {"content": ["not text"]}}]}):
            with self.subTest(payload=payload), patch.object(ai.httpx, "post", return_value=httpx.Response(200, json=payload)):
                with self.assertRaises(ai.ProviderError) as error:
                    ai.call_groq("key", "model", "system", "draft", 40)
                self.assertEqual(error.exception.kind, "bad_output")

    def test_gemini_retry_shares_budget_and_closes_client(self):
        client = Mock()
        client.models.generate_content.side_effect = [
            errors.ClientError(400, {"error": {"message": "thinking_config unsupported", "status": "INVALID_ARGUMENT"}}),
            SimpleNamespace(text='{"ok":true}'),
        ]
        with patch("google.genai.Client", return_value=client) as factory, patch.object(ai.time, "monotonic", side_effect=[100, 100, 125]):
            self.assertEqual(ai.call_gemini("key", "gemini-3.5-flash", "system", "draft", 40), '{"ok":true}')
        first, second = [call.kwargs for call in client.models.generate_content.call_args_list]
        self.assertEqual(first["config"].http_options.timeout, 40000)
        self.assertEqual(second["config"].http_options.timeout, 15000)
        self.assertIsNotNone(first["config"].thinking_config)
        self.assertIsNone(second["config"].thinking_config)
        self.assertEqual(second["config"].max_output_tokens, 12000)
        self.assertEqual(first["contents"], second["contents"])
        self.assertEqual(factory.call_args.kwargs["http_options"].retry_options.attempts, 1)
        client.close.assert_called_once()

    def test_gemini_failure_closes_client_and_expired_retry_is_not_sent(self):
        client = Mock()
        client.models.generate_content.side_effect = errors.ClientError(400, {"error": {"message": "thinking unsupported"}})
        with patch("google.genai.Client", return_value=client), patch.object(ai.time, "monotonic", side_effect=[0, 0, 40]):
            with self.assertRaises(ai.ProviderError) as error:
                ai.call_gemini("key", "gemini-3.5-flash", "system", "draft", 40)
        self.assertEqual(error.exception.kind, "timeout")
        self.assertEqual(client.models.generate_content.call_count, 1)
        client.close.assert_called_once()

    def test_gemini_does_not_retry_thinking_error_when_no_setting_was_sent(self):
        client = Mock()
        client.models.generate_content.side_effect = errors.ClientError(400, {"error": {"message": "thinking unsupported"}})
        with patch("google.genai.Client", return_value=client), self.assertRaises(ai.ProviderError):
            ai.call_gemini("key", "custom-model", "system", "draft", 40)
        self.assertEqual(client.models.generate_content.call_count, 1)
        client.close.assert_called_once()

    def test_gemini_httpx2_timeout_without_message_is_classified(self):
        client = Mock()
        client.models.generate_content.side_effect = httpx2.ReadTimeout("")
        with patch("google.genai.Client", return_value=client), self.assertRaises(ai.ProviderError) as error:
            ai.call_gemini("key", "gemini-3.5-flash", "system", "draft", 40)
        self.assertEqual(error.exception.kind, "timeout")
        client.close.assert_called_once()

    def test_gemini_cleanup_error_does_not_discard_success_or_log_content(self):
        client = Mock()
        client.models.generate_content.return_value = SimpleNamespace(text='{"ok":true}')
        client.close.side_effect = RuntimeError("PRIVATE DRAFT")
        with patch("google.genai.Client", return_value=client), self.assertLogs("chalkwise.ai", level="WARNING") as logs:
            self.assertEqual(ai.call_gemini("key", "gemini-3.5-flash", "system", "draft", 40), '{"ok":true}')
        self.assertNotIn("PRIVATE DRAFT", " ".join(logs.output))


class ChainTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            "PROVIDER_ORDER": "gemini,groq", "GEMINI_MODELS": "g1,g2", "GROQ_MODELS": "q1,q2",
            "AI_TOTAL_TIME_BUDGET_SECONDS": "55", "AI_PER_CALL_TIMEOUT_SECONDS": "40",
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        self.keys = ai.Keys(gemini="test-gemini", groq="test-groq")

    def run_chain(self, caller, validate=lambda data: data):
        with patch.dict(ai.CALLERS, {"gemini": caller, "groq": caller}):
            return ai.generate_json("system", "private draft", self.keys, validate)

    def test_duplicate_configuration_is_attempted_once_in_original_order(self):
        caller = Mock(side_effect=[ai.ProviderError("not_found")] * 3 + ['{"ok":true}'])
        with patch.dict(os.environ, {"PROVIDER_ORDER": "gemini,gemini,groq,groq", "GEMINI_MODELS": "g1,g1,g2", "GROQ_MODELS": "q1,q1,q2"}):
            result = self.run_chain(caller)
        self.assertEqual([c.args[1] for c in caller.call_args_list], ["g1", "g2", "q1", "q2"])
        self.assertEqual(result.model, "q2")
        self.assertEqual(len(result.attempts), 4)

    def test_auth_and_timeout_skip_provider_but_rate_limit_keeps_next_model(self):
        for kind, expected in (("auth", "q1"), ("timeout", "q1"), ("rate_limit", "g2"), ("bad_output", "g2")):
            with self.subTest(kind=kind):
                caller = Mock(side_effect=[ai.ProviderError(kind), '{"ok":true}'])
                self.assertEqual(self.run_chain(caller).model, expected)
                self.assertEqual(caller.call_count, 2)

    def test_validation_failure_falls_back_and_success_stops_calls(self):
        caller = Mock(side_effect=['{"ok":false}', '{"ok":true}'])

        def validate(data):
            if not data["ok"]:
                raise ai.ProviderError("bad_output")
            return data

        self.assertEqual(self.run_chain(caller, validate).data, {"ok": True})
        self.assertEqual(caller.call_count, 2)

    def test_fallback_timeout_uses_remaining_total_budget(self):
        now = [0]
        timeouts = []

        def caller(*args):
            timeouts.append(args[-1])
            if len(timeouts) == 1:
                now[0] += 40
                raise ai.ProviderError("timeout")
            return '{"ok":true}'

        with patch.object(ai.time, "monotonic", side_effect=lambda: now[0]):
            self.run_chain(caller)
        self.assertEqual(timeouts, [40, 13])

    def test_no_new_call_when_total_budget_is_exhausted(self):
        now = [0]

        def caller(*args):
            now[0] = 55
            raise ai.ProviderError("bad_output")

        mock = Mock(side_effect=caller)
        with patch.object(ai.time, "monotonic", side_effect=lambda: now[0]), self.assertRaises(FriendlyError):
            self.run_chain(mock)
        self.assertEqual(mock.call_count, 1)

    def test_small_per_call_timeout_is_respected(self):
        caller = Mock(return_value='{"ok":true}')
        with patch.dict(os.environ, {"AI_PER_CALL_TIMEOUT_SECONDS": "2"}):
            self.run_chain(caller)
        self.assertEqual(caller.call_args.args[-1], 2)

    def test_no_keys_no_calls(self):
        self.keys = ai.Keys()
        caller = Mock()
        with self.assertRaises(FriendlyError) as error:
            self.run_chain(caller)
        self.assertEqual(error.exception.code, "no_ai_key")
        caller.assert_not_called()

    def test_unavailable_and_timeout_have_actionable_error_without_retry_promise(self):
        for kinds in (("unavailable",) * 4, ("timeout",) * 2, ("unavailable", "timeout", "unavailable", "timeout")):
            caller = Mock(side_effect=[ai.ProviderError(kind) for kind in kinds])
            with self.subTest(kinds=kinds), self.assertRaises(FriendlyError) as error:
                self.run_chain(caller)
            self.assertEqual(error.exception.code, "ai_unavailable")
            self.assertEqual(error.exception.status_code, 503)
            self.assertNotIn("second try", error.exception.message)

    def test_mixed_output_failure_is_not_reported_as_service_outage(self):
        caller = Mock(side_effect=[ai.ProviderError("unavailable"), ai.ProviderError("bad_output")] * 2)
        with self.assertRaises(FriendlyError) as error:
            self.run_chain(caller)
        self.assertEqual(error.exception.code, "ai_failed")

    def test_provider_error_content_is_not_logged(self):
        caller = Mock(side_effect=[ai.ProviderError("bad_output", "PRIVATE DRAFT AND SECRET KEY"), '{"ok":true}'])
        with self.assertLogs("chalkwise.ai", level="WARNING") as logs:
            self.run_chain(caller)
        self.assertNotIn("PRIVATE DRAFT", " ".join(logs.output))
        self.assertIn("kind=bad_output", " ".join(logs.output))


if __name__ == "__main__":
    unittest.main()
