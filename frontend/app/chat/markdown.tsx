import { memo, type ComponentProps } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import CopyButton from "./copy-button";

type Node = {
  type: string;
  value?: unknown;
  children?: Node[];
};

const remarkPlugins = [remarkGfm];
const rehypePlugins = [rehypeHighlight];

// Images would load from any server the model names, so they are left out.
const disallowedElements = ["img"];

const components: Components = {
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
    <div className="my-4 overflow-hidden rounded-xl border border-line bg-panel first:mt-0 last:mb-0">
      <div className="flex items-center justify-between border-b border-line bg-surface py-1 pr-1.5 pl-4">
        <span className="font-mono text-xs text-muted">{language ?? "text"}</span>
        <CopyButton text={node ? textOf(node).replace(/\n$/, "") : ""} label="Copy code" />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">{children}</pre>
    </div>
  );
}

// Saved messages never change, so they don't need to be parsed again on every render.
export default memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
        disallowedElements={disallowedElements}
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
