// Raw model HTML is never rendered. Images could contact arbitrary external servers.
export const markdownSafety = {
  remarkPlugins: [remarkGfm],
  skipHtml: true,
  disallowedElements: ["img"],
};
import remarkGfm from "remark-gfm";
