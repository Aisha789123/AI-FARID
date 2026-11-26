import { createElement, memo, useRef, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import CopyButton from "./copy-button";
import ResponseCopy from "./response-copy";
import { formattedResponse } from "../../lib/clipboard";
import { markdownSafety } from "../../lib/markdown-safety";

type Node = {
  type: string;
  value?: unknown;
  children?: Node[];
};

const rehypePlugins = [rehypeHighlight];

// Each block takes its direction from its own text, so an Urdu line reads right-to-left
// even between Dutch or English lines.
function autoDir(tag: string) {
  return function Block(props: ExtraProps) {
    return createElement(tag, { ...withoutNode(props), dir: "auto" });
  };
}

// react-markdown passes its syntax tree node as a prop; it must not end up on the HTML element.
function withoutNode<T extends ExtraProps>(props: T): Omit<T, "node"> {
  const rest = { ...props };
  delete rest.node;
  return rest;
}

const blocks = ["p", "ul", "ol", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "th", "td"] as const;

const components: Components = {
  ...Object.fromEntries(blocks.map((tag) => [tag, autoDir(tag)])),
  // Code always reads left-to-right, also inside a right-to-left paragraph.
  code: (props) => <code dir="ltr" {...withoutNode(props)} />,
  // Unsafe links (e.g. javascript:) arrive here with an empty href; show them as plain text.
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto first:mt-0 last:mb-0">
      <table>{children}</table>
    </div>
  ),
  pre: CodeBlock,
};

function textOf(node: Node): string {
  if (node.type === "text") return String(node.value);
  return node.children?.map(textOf).join("") ?? "";
}

function CodeBlock({ node, children }: ComponentProps<"pre"> & ExtraProps) {
  const code = node?.children[0];
  const classes = code?.type === "element" ? code.properties.className : null;
  const language = Array.isArray(classes)
    ? classes.map(String).find((name) => name.startsWith("language-"))?.slice("language-".length)
    : undefined;

  return (
    <div dir="ltr" className="my-4 overflow-hidden rounded-xl border border-line bg-panel first:mt-0 last:mb-0">
      <div data-copy-exclude className="flex items-center justify-between border-b border-line bg-surface py-1 pr-1.5 pl-4">
        <span className="font-mono text-xs text-muted">{language ?? "text"}</span>
        <CopyButton text={node ? textOf(node).replace(/\n$/, "") : ""} label="Copy code" />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">{children}</pre>
    </div>
  );
}

// Saved messages never change, so they don't need to be parsed again on every render.
export default memo(function Markdown({ text, copy = false, children }: { text: string; copy?: boolean; children?: ReactNode }) {
  const response = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="markdown" ref={response}>
        <ReactMarkdown
          rehypePlugins={rehypePlugins}
          components={components}
          {...markdownSafety}
        >
          {text}
        </ReactMarkdown>
      </div>
      {copy && (
        <div className="mt-2 -ml-2 flex flex-wrap items-center gap-2">
          <ResponseCopy markdown={text} formatted={() => formattedResponse(response.current!)} />
          {children}
        </div>
      )}
    </>
  );
});
