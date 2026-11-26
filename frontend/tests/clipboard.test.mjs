import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { formattedResponse, writeClipboard } from "../lib/clipboard.ts";
import { markdownSafety } from "../lib/markdown-safety.ts";

globalThis.ClipboardItem = class {
  constructor(items) { this.items = items; }
  async getType(type) { return this.items[type]; }
};

test("formatted copying supplies both MIME types and preserves Unicode", async () => {
  const text = "اردو\nHello";
  const html = '<p dir="auto">اردو<br>Hello</p>';
  await writeClipboard({
    async write([item]) {
      assert.equal(await (await item.getType("text/html")).text(), html);
      assert.equal(await (await item.getType("text/plain")).text(), text);
    },
    writeText: () => assert.fail("Unexpected text fallback"),
  }, text, html);
});

test("rich clipboard rejection falls back to the rendered plain text", async () => {
  const result = await writeClipboard({
    write: async () => { throw new Error("Unsupported"); },
    writeText: async (value) => assert.equal(value, "Hello\nworld"),
  }, "Hello\nworld", "<p>Hello<br>world</p>");
  assert.equal(result, "fallback");
});

test("missing rich clipboard support is explicitly reported as a fallback", async (t) => {
  t.mock.method(globalThis, "ClipboardItem", () => { throw new Error("Cannot create item"); });
  const clipboard = { writeText: async (text) => assert.equal(text, "Cell") };
  assert.equal(await writeClipboard(clipboard, "Cell", "<table></table>"), "fallback");
});

test("Markdown is written verbatim and clipboard errors propagate", async () => {
  const markdown = "**اردو**\n\n1. item\n";
  await writeClipboard({ writeText: async (text) => assert.equal(text, markdown) }, markdown);
  await assert.rejects(writeClipboard({
    write: async () => { throw new Error("Unsupported"); },
    writeText: async () => { throw new Error("Denied"); },
  }, "text", "<p>text</p>"), /Denied/);
});

test("copy representation removes marked interface controls from the clone", () => {
  let excluded = false;
  let cleanedUp = false;
  const copy = {
    querySelectorAll: (selector) => selector === "[data-copy-exclude]" ? [{ remove: () => { excluded = true; } }] : [],
    get innerText() { return excluded ? "اردو" : "اردو Copy code"; },
    get innerHTML() { return excluded ? '<p dir="auto">اردو</p>' : "<button>Copy code</button>"; },
  };
  const response = {
    cloneNode: () => copy,
    ownerDocument: {
      createElement: () => ({
        style: {}, setAttribute() {}, append() {},
        remove() { cleanedUp = true; },
      }),
      body: { append() {} },
    },
  };
  assert.deepEqual(formattedResponse(response), { text: "اردو", html: '<p dir="auto">اردو</p>' });
  assert.equal(cleanedUp, true);
});

test("the rendered source excludes model HTML and neutralizes unsafe links", () => {
  const markdown = [
    "# اردو", "[safe](https://example.com)", "[unsafe](javascript:alert%281%29)",
    "![remote](https://example.com/image.png)", "<img src=x onerror=alert(1)>",
    "<script>alert(1)</script>",
  ].join("\n\n");
  const html = renderToStaticMarkup(createElement(ReactMarkdown, markdownSafety, markdown));
  assert.match(html, /<h1>اردو<\/h1>/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.doesNotMatch(html, /javascript:|<img|onerror|<script/i);
});

test("a rich response fixture renders a semantic table and writes it as HTML", async () => {
  const markdown = [
    "# Fixture", "", "**Bold** and *italic*", "",
    "1. Ordered", "   - Nested", "", "- Unordered", "",
    "| Language | Greeting |", "| --- | --- |", "| Urdu | سلام |", "",
    "> Quote with [a safe link](https://example.com) and `inline`.", "",
    "```text", "Unicode café", "```",
  ].join("\n");
  const html = renderToStaticMarkup(createElement(ReactMarkdown, markdownSafety, markdown));
  for (const tag of ["h1", "strong", "em", "ol", "ul", "table", "thead", "tbody", "tr", "th", "td", "blockquote", "a", "pre", "code"]) {
    assert.ok(html.includes("<" + tag + ">") || html.includes("<" + tag + " "), tag);
  }
  assert.match(html, /<li>Ordered\s*<ul>/);
  assert.match(html, /<td>سلام<\/td>/);
  assert.doesNotMatch(html, /<button|<svg|background|color:/);
  const plain = "Fixture\nBold and italic\nLanguage\tGreeting\nUrdu\tسلام\nUnicode café";
  const result = await writeClipboard({
    async write([item]) {
      assert.equal(await (await item.getType("text/html")).text(), html);
      assert.equal(await (await item.getType("text/plain")).text(), plain);
    },
    writeText: () => assert.fail("Unexpected fallback"),
  }, plain, html);
  assert.equal(result, "formatted");
});
