export function formattedResponse(response: HTMLElement) {
  const copy = response.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-copy-exclude]").forEach((control) => control.remove());
  copy.querySelectorAll("[class]").forEach((element) => element.removeAttribute("class"));
  copy.querySelectorAll("table").forEach((table) => {
    table.setAttribute("style", "border-collapse: collapse");
  });
  copy.querySelectorAll("th, td").forEach((cell) => {
    cell.setAttribute("style", "border: 1px solid #808080; padding: 4px 8px");
  });
  copy.querySelectorAll("pre, code").forEach((element) => {
    element.setAttribute("style", "font-family: monospace");
  });
  // Read the rendered text while the clone has a layout so blocks and line breaks survive.
  const container = response.ownerDocument.createElement("div");
  container.style.cssText = "position:fixed;inset-inline-start:-10000px;top:0;width:1000px";
  container.setAttribute("aria-hidden", "true");
  container.inert = true;
  container.append(copy);
  response.ownerDocument.body.append(container);
  try {
    return { text: copy.innerText, html: copy.innerHTML };
  } finally {
    container.remove();
  }
}

export async function writeClipboard(clipboard: Clipboard | undefined, text: string, html?: string) {
  if (!clipboard?.writeText && !clipboard?.write) throw new Error("Clipboard unavailable");
  if (html !== undefined && typeof ClipboardItem !== "undefined" && clipboard?.write) {
    try {
      await clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      })]);
      return "formatted";
    } catch {
      // Some browser configurations allow text writes only.
    }
  }
  if (!clipboard?.writeText) throw new Error("Text clipboard unavailable");
  await clipboard.writeText(text);
  return html === undefined ? "plain" : "fallback";
}
