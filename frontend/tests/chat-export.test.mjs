import assert from "node:assert/strict";
import test from "node:test";
import { formatChatExport } from "../lib/chat-export.ts";

test("exports selected messages in order with Unicode, tables and code intact", () => {
  const code = ["```js", "let n = 1;", "```"].join("\n");
  const table = "| A | B |\n| --- | --- |\n| سلام | 東京 |";
  const chat = {
    id: "internal-id", title: "A*B", pinned: true, updatedAt: 123456,
    messages: [{ role: "user", text: "اردو", internal: "excluded" }, { role: "assistant", text: table + "\n\n" + code }],
  };
  const md = formatChatExport(chat, "md");
  assert.equal(md.filename, "A-B.md");
  assert.equal(md.text, "# A\\*B\n\n## User\n\nاردو\n\n## Assistant\n\n" + table + "\n\n" + code + "\n");
  const plain = formatChatExport(chat, "txt");
  assert.equal(plain.filename, "A-B.txt");
  assert.equal(plain.text, "A*B\n\nUser:\n\nاردو\n\nAssistant:\n\n" + table + "\n\n" + code + "\n");
});

test("export filenames avoid paths, Windows device names and trailing dots", () => {
  for (const title of ["", "  ", "CON", "AUX.log", "LPT¹", "..."]) {
    assert.equal(formatChatExport({ title, messages: [] }, "md").filename.toLowerCase(), "conversation.md");
  }
  const exportResult = formatChatExport({ title: "../اردو: test.", messages: [] }, "txt");
  assert.equal(exportResult.filename, "-اردو- test.txt");
  assert.equal(exportResult.text, "../اردو: test.\n");
});
