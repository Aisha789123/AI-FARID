import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Node strips TypeScript types, but the component test also needs JSX compilation.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && context.parentURL?.includes("/app/chat/")) {
      for (const extension of [".tsx", ".ts"]) {
        const url = new URL(specifier + extension, context.parentURL);
        if (existsSync(url)) return nextResolve(url.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const source = readFileSync(new URL(url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
const { default: Markdown } = await import("../app/chat/markdown.tsx");
hooks.deregister();

test("a saved response renders one primary Copy, one options trigger and an independent code copy", () => {
  const text = "A sample\n\n```js\nlet n = 1;\n```";
  const html = renderToStaticMarkup(createElement(Markdown, { text, copy: true }));
  assert.equal([...html.matchAll(/aria-label="Copy formatted response"/g)].length, 1);
  assert.equal([...html.matchAll(/aria-label="Copy options"/g)].length, 1);
  assert.equal([...html.matchAll(/aria-label="Copy code"/g)].length, 1);
  assert.match(html, /<div [^>]*hidden=""[^>]*><button[^>]*>Copy formatted text<\/button><button[^>]*>Copy as Markdown<\/button>/);
  const streaming = renderToStaticMarkup(createElement(Markdown, { text }));
  assert.doesNotMatch(streaming, /Copy formatted response|Copy options/);
});
