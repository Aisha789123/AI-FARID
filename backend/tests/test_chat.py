"""Offline tests for the Ollama settings, the context budget and the chat endpoints.

Ollama is replaced by httpx.MockTransport, whatever OLLAMA_URL is. A request without a fake Ollama,
a connection to Ollama's port or to any other machine fails the test.
Run from the backend folder: python -m unittest discover tests -v
"""

import ipaddress
import json
import os
import socket
import unittest
from unittest import mock
from urllib.parse import urlsplit

import httpx
from fastapi.testclient import TestClient

from app import ai
from app.main import app, ndjson

RealClient = httpx.AsyncClient
client = TestClient(app)
USER = {"role": "user", "content": "Hallo"}
BUDGET = ai.CONTEXT_TOKENS - ai.REPLY_TOKENS - ai.estimate_tokens(ai.SYSTEM_PROMPT)
real_connect = socket.socket.connect
OLLAMA_PORTS = {11434, urlsplit(ai.OLLAMA_URL).port or 80}


def connect(sock, address):
    # asyncio on Windows connects to itself on this machine, so only that is allowed, and never Ollama's port.
    host, port = address[:2]
    if port in OLLAMA_PORTS or not ipaddress.ip_address(host).is_loopback:
        raise AssertionError(f"network connection attempted: {address}")
    return real_connect(sock, address)


def unexpected(request):
    raise AssertionError(f"request to Ollama without a fake: {request.url}")


def setUpModule():
    for guard in (mock.patch.object(socket.socket, "connect", connect), ollama(unexpected)):
        guard.start()
        unittest.addModuleCleanup(guard.stop)


def ollama(handler):
    """Sends the app's requests to Ollama to handler instead of the network."""
    def make(**kwargs):
        return RealClient(transport=httpx.MockTransport(handler), **kwargs)
    return mock.patch.object(ai.httpx, "AsyncClient", make)


def chunk(text):
    return {"message": {"role": "assistant", "content": text}, "done": False}


def done(reason="stop", text=""):
    data = {"message": {"role": "assistant", "content": text}, "done": True}
    if reason is not None:
        data["done_reason"] = reason
    return data


def body(*items):
    return "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in items).encode()


class Stream(httpx.AsyncByteStream):
    """A response body that can fail halfway and remembers whether it was closed."""

    def __init__(self, *parts, error=None):
        self.parts, self.error, self.closed = parts, error, False

    async def __aiter__(self):
        for part in self.parts:
            yield part
        if self.error:
            raise self.error

    async def aclose(self):
        self.closed = True


def post(path, *items, messages=None, handler=None, **options):
    """Posts to the app with a fake Ollama. Returns the response, the NDJSON lines and the requests to Ollama."""
    requests = []

    def record(request):
        requests.append(json.loads(request.content))
        return handler(request) if handler else httpx.Response(200, content=body(*items))

    with ollama(record):
        response = client.post(path, json={"messages": messages or [USER], **options})
    lines = [json.loads(line) for line in response.text.splitlines() if line] if path == "/chat/stream" else []
    return response, lines, requests


def used(messages):
    return sum(ai.estimate_tokens(message["content"]) for message in messages)


class SettingsTest(unittest.TestCase):
    def test_constants(self):
        self.assertEqual(ai.CONTEXT_TOKENS, 4096)
        self.assertEqual(ai.REPLY_TOKENS, 1024)

    def test_payload(self):
        payload = ai.build_payload([USER], stream=True)
        self.assertEqual(payload["model"], ai.OLLAMA_MODEL)
        self.assertEqual(payload["options"], {"num_ctx": ai.CONTEXT_TOKENS, "num_predict": ai.REPLY_TOKENS})
        self.assertEqual(payload["messages"], [{"role": "system", "content": ai.SYSTEM_PROMPT}, USER])
        # No sampling settings or seed: the model's own defaults stay in use.
        self.assertEqual(set(payload), {"model", "messages", "stream", "options"})

    @unittest.skipIf("OLLAMA_MODEL" in os.environ, "OLLAMA_MODEL is set")
    def test_default_model(self):
        self.assertEqual(ai.OLLAMA_MODEL, "qwen3:4b-instruct-2507-q4_K_M")

    def test_both_endpoints_send_the_same_settings(self):
        with mock.patch("app.main.clock_context", return_value="Runtime clock fixture") as clock:
            _, _, streamed = post("/chat/stream", chunk("Hoi"), done(), timezone="Europe/Amsterdam")
            _, _, plain = post("/chat", done(text="Hoi"), timezone="Europe/Amsterdam")
        self.assertEqual(clock.call_count, 2)
        clock.assert_called_with("Europe/Amsterdam")
        self.assertTrue(streamed[0].pop("stream"))
        self.assertFalse(plain[0].pop("stream"))
        self.assertEqual(streamed, plain)
        self.assertEqual(plain[0]["options"], {"num_ctx": 4096, "num_predict": 1024})

    def test_system_prompt_uses_trusted_clock_and_preserves_uncertainty(self):
        _, _, sent = post("/chat", done(text="Hoi"))
        system = sent[0]["messages"][0]
        self.assertEqual(system["role"], "system")
        self.assertIn("Use the runtime clock", system["content"])
        self.assertIn("Do not guess recent events", system["content"])
        self.assertIn("UTC (user timezone unknown)", system["content"])


class ContextTest(unittest.TestCase):
    def test_room_for_system_prompt_history_and_reply(self):
        self.assertEqual(BUDGET + ai.estimate_tokens(ai.SYSTEM_PROMPT) + ai.REPLY_TOKENS, ai.CONTEXT_TOKENS)

    def test_short_message(self):
        self.assertEqual(ai.fit_context([USER]), ([USER], False))

    def test_long_history(self):
        messages = [{"role": ("user", "assistant")[i % 2], "content": f"{i} " + "woord " * 240} for i in range(19)]
        messages.append({"role": "user", "content": "Vat samen."})
        kept, shortened = ai.fit_context(messages)
        self.assertLess(len(kept), len(messages))
        self.assertEqual(kept[-1], messages[-1])
        self.assertLessEqual(used(kept), BUDGET)
        # Whole messages are the newest ones, in order.
        self.assertEqual(kept[-3:], messages[-3:])
        self.assertTrue(shortened)
        self.assertIn(ai.OMITTED, kept[0]["content"])

    def test_long_user_message_is_kept_whole(self):
        newest = {"role": "user", "content": "x" * 4000}
        old = {"role": "assistant", "content": "y" * 8000}
        kept, _ = ai.fit_context([old, newest])
        self.assertEqual(kept[-1], newest)
        self.assertLessEqual(used(kept), BUDGET)

    def test_message_at_the_limit(self):
        # Digits and Urdu letters count as exactly one token each, so the limit is exact.
        for char in ("1", "ب"):
            fits = {"role": "user", "content": char * (BUDGET - ai.MESSAGE_OVERHEAD)}
            self.assertEqual(ai.fit_context([fits]), ([fits], False))
            with self.assertRaises(ai.AIError) as caught:
                ai.fit_context([{"role": "user", "content": char * (BUDGET - ai.MESSAGE_OVERHEAD + 1)}])
            self.assertEqual(caught.exception.status_code, 413)

    def test_full_message_leaves_no_room_for_history(self):
        newest = {"role": "user", "content": "1" * (BUDGET - ai.MESSAGE_OVERHEAD)}
        kept, shortened = ai.fit_context([USER, {"role": "assistant", "content": "Hoi"}, newest])
        self.assertEqual((kept, shortened), ([newest], False))

    def test_estimates(self):
        self.assertEqual(ai.estimate_tokens("Hallo"), 2 + 8)
        self.assertEqual(ai.estimate_tokens("سلام دنیا"), 9 + 8)
        self.assertEqual(ai.estimate_tokens("😀" * 10), 20 + 8)
        self.assertEqual(ai.estimate_tokens("1234567890" * 100), 1000 + 8)
        self.assertEqual(ai.estimate_tokens("café"), 3 + 8)

    def test_code_is_shortened_with_closed_fences(self):
        code = "```python\n" + "".join(f"def f{i}(x):\n    return x * {i}\n\n" for i in range(600)) + "```"
        kept, shortened = ai.fit_context([{"role": "assistant", "content": code}, USER])
        self.assertTrue(shortened)
        self.assertIn(ai.OMITTED_CODE, kept[0]["content"])
        self.assertEqual(kept[0]["content"].count("```") % 2, 0)
        self.assertLessEqual(used(kept), BUDGET)


class StreamTest(unittest.TestCase):
    def test_complete_reply(self):
        response, lines, _ = post("/chat/stream", chunk("Hallo"), chunk(", hoe gaat het?"), done("stop"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "application/x-ndjson")
        self.assertEqual(lines, [
            {"context_messages": 1, "context_shortened": False},
            {"text": "Hallo"},
            {"text": ", hoe gaat het?"},
            {"done": True, "truncated": False},
        ])

    def test_length_limit(self):
        _, lines, _ = post("/chat/stream", chunk("Hier is een uitgebreide uitleg"), done("length"))
        self.assertEqual(lines[1:], [{"text": "Hier is een uitgebreide uitleg"}, {"done": True, "truncated": True}])

    def test_missing_or_unknown_done_reason_is_complete(self):
        for reason in (None, "something new"):
            _, lines, _ = post("/chat/stream", chunk("Hoi"), done(reason))
            self.assertEqual(lines[-1], {"done": True, "truncated": False})

    def test_text_in_the_last_line(self):
        _, lines, _ = post("/chat/stream", chunk("Begin "), done("length", text="einde"))
        self.assertEqual(lines[1:], [{"text": "Begin "}, {"text": "einde"}, {"done": True, "truncated": True}])

    def test_unicode(self):
        _, lines, _ = post("/chat/stream", chunk("سلام 😀 é"), done())
        self.assertEqual(lines[1], {"text": "سلام 😀 é"})

    def test_empty_reply(self):
        for reason in ("stop", "length", "load", "unload"):
            response, _, _ = post("/chat/stream", chunk(""), done(reason))
            self.assertEqual(response.status_code, 502)
            self.assertEqual(response.json()["detail"], "The AI model returned an empty reply. Please try again.")

    def test_stream_without_done(self):
        _, lines, _ = post("/chat/stream", chunk("Halverwege"))
        self.assertEqual(lines[1:], [
            {"text": "Halverwege"},
            {"error": "The connection to the AI model was lost. Please try again."},
        ])

    def test_invalid_json(self):
        handler = lambda request: httpx.Response(200, content=body(chunk("Hoi")) + b"{not json\n")  # noqa: E731
        _, lines, _ = post("/chat/stream", handler=handler)
        self.assertEqual(lines[-1], {"error": "The connection to the AI model was lost. Please try again."})
        self.assertNotIn("done", json.dumps(lines))

        handler = lambda request: httpx.Response(200, content=b"{not json\n")  # noqa: E731
        response, _, _ = post("/chat/stream", handler=handler)
        self.assertEqual(response.status_code, 502)

    def test_ollama_error(self):
        response, _, _ = post("/chat/stream", {"error": "internal detail"})
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("internal detail", response.text)

        _, lines, _ = post("/chat/stream", chunk("Hoi"), {"error": "internal detail"})
        self.assertEqual(lines[-1], {"error": "The AI model returned an error. Please try again."})

    def test_model_missing(self):
        response, _, _ = post("/chat/stream", handler=lambda request: httpx.Response(404))
        self.assertEqual(response.status_code, 503)
        self.assertIn("ollama pull", response.json()["detail"])

    def test_ollama_unreachable(self):
        def refuse(request):
            raise httpx.ConnectError("refused")
        response, _, _ = post("/chat/stream", handler=refuse)
        self.assertEqual(response.status_code, 503)

    def test_timeout(self):
        def slow(request):
            raise httpx.ReadTimeout("slow")
        response, _, _ = post("/chat/stream", handler=slow)
        self.assertEqual(response.status_code, 504)

        stream = Stream(body(chunk("Hoi")), error=httpx.ReadTimeout("slow"))
        _, lines, _ = post("/chat/stream", handler=lambda request: httpx.Response(200, stream=stream))
        self.assertEqual(lines[1:], [{"text": "Hoi"}, {"error": "The AI model took too long to respond. Please try again."}])
        self.assertTrue(stream.closed)

    def test_one_done_line(self):
        _, lines, _ = post("/chat/stream", chunk("a"), chunk("b"), done("length", text="c"), chunk("ignored"))
        self.assertEqual(sum("done" in line for line in lines), 1)
        self.assertEqual(lines[-1], {"done": True, "truncated": True})

    def test_context_metadata(self):
        messages = [{"role": ("user", "assistant")[i % 2], "content": "woord " * 400} for i in range(9)]
        _, lines, requests = post("/chat/stream", chunk("Hoi"), done(), messages=messages)
        context = lines[0]
        self.assertEqual(set(context), {"context_messages", "context_shortened"})
        self.assertLess(context["context_messages"], len(messages))
        # The system prompt plus the messages the model really got.
        self.assertEqual(len(requests[0]["messages"]), context["context_messages"] + 1)

    def test_too_long_message_never_reaches_ollama(self):
        message = {"role": "user", "content": "1" * (BUDGET - ai.MESSAGE_OVERHEAD + 1)}
        response, _, requests = post("/chat/stream", messages=[message])
        self.assertEqual(response.status_code, 413)
        self.assertEqual(requests, [])


class GuardTest(unittest.IsolatedAsyncioTestCase):
    async def test_requests_without_a_fake_fail(self):
        with self.assertRaisesRegex(AssertionError, "without a fake"):
            await ai.generate_reply([USER])

    def test_connections_to_ollama_or_other_machines_fail(self):
        for address in (("127.0.0.1", 11434), ("127.0.0.1", urlsplit(ai.OLLAMA_URL).port or 80), ("192.0.2.1", 80)):
            with socket.socket() as sock, self.assertRaisesRegex(AssertionError, "network connection"):
                sock.connect(address)


class CancelTest(unittest.IsolatedAsyncioTestCase):
    async def test_closing_the_reply_closes_the_ollama_stream(self):
        stream = Stream(body(chunk("a"), chunk("b"), done()))
        with ollama(lambda request: httpx.Response(200, stream=stream)):
            pieces = ai.stream_reply([USER])
            self.assertEqual(await anext(pieces), {"text": "a"})
            await pieces.aclose()
        self.assertTrue(stream.closed)

    async def test_disconnect_closes_the_ollama_stream(self):
        # What happens when the browser stops reading: the NDJSON generator is closed.
        stream = Stream(body(chunk("a"), chunk("b"), done()))
        with ollama(lambda request: httpx.Response(200, stream=stream)):
            pieces = ai.stream_reply([USER])
            lines = ndjson({"context_messages": 1, "context_shortened": False}, await anext(pieces), pieces)
            self.assertEqual(json.loads(await anext(lines)), {"context_messages": 1, "context_shortened": False})
            self.assertEqual(json.loads(await anext(lines)), {"text": "a"})
            await lines.aclose()
        self.assertTrue(stream.closed)


class ChatTest(unittest.TestCase):
    def test_malformed_model_responses_are_controlled_on_both_routes(self):
        for malformed in (b"null", b"[]", b"42", b'{"message":null}', b'{"message":{"content":17}}',
                          b'{"done":"true"}', b"{not json"):
            for path in ("/chat", "/chat/stream"):
                with self.subTest(malformed=malformed, path=path):
                    response, _, _ = post(path, handler=lambda request: httpx.Response(200, content=malformed + b"\n"))
                    self.assertEqual(response.status_code, 502)
                    self.assertEqual(response.json()["detail"], "The connection to the AI model was lost. Please try again.")

        def interrupted(request):
            return httpx.Response(200, content=body(chunk("Partial")) + b'{"message":[]}\n')

        response, lines, _ = post("/chat/stream", handler=interrupted)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(lines[1:], [
            {"text": "Partial"}, {"error": "The connection to the AI model was lost. Please try again."},
        ])

    def test_complete_reply(self):
        response, _, _ = post("/chat", done("stop", text=" Hallo! "))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"reply": "Hallo!", "truncated": False})

    def test_length_limit(self):
        response, _, _ = post("/chat", done("length", text="Een lang antwoord"))
        self.assertEqual(response.json(), {"reply": "Een lang antwoord", "truncated": True})

    def test_missing_done_reason(self):
        response, _, _ = post("/chat", done(None, text="Hoi"))
        self.assertEqual(response.json(), {"reply": "Hoi", "truncated": False})

    def test_errors(self):
        def refuse(request):
            raise httpx.ConnectError("refused")

        def slow(request):
            raise httpx.ReadTimeout("slow")

        cases = [
            (lambda request: httpx.Response(200, content=body(done("load"))), 502),
            (lambda request: httpx.Response(404), 503),
            (lambda request: httpx.Response(500), 502),
            (refuse, 503),
            (slow, 504),
        ]
        for handler, status in cases:
            response, _, _ = post("/chat", handler=handler)
            self.assertEqual(response.status_code, status)
            self.assertIsInstance(response.json()["detail"], str)

    def test_validation(self):
        response = client.post("/chat", json={"messages": [{"role": "assistant", "content": "Hoi"}]})
        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main()
