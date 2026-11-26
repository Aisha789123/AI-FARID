export type ThemePreference = "light" | "dark" | "system";

export const appearanceKey = "ai-farid:appearance";
export const appearanceStyleId = "appearance-override";
const systemDarkQuery = "(prefers-color-scheme: dark)";
const themeQueries = { system: systemDarkQuery, light: "not all", dark: "all" };

// The entire dark palette switches together, including the browser and logo.
export const appearanceStyles = `
@media ${systemDarkQuery} {
  :root:root {
    color-scheme: dark;
    --logo-invert: 1;
    --scrollbar-thumb: #71717a;
    --background: #0a0a0a;
    --foreground: #fafafa;
    --muted: #a1a1aa;
    --surface: #1c1c1e;
    --panel: #111111;
    --line: #27272a;
    --code-keyword: #c4a7e7;
    --code-string: #9ccfa5;
    --code-number: #e0b07a;
    --code-title: #8fb8e8;
    --code-type: #7fc8c8;
    --code-comment: #8b8b94;
  }
}
`;

export function parseTheme(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function readTheme(storage: Pick<Storage, "getItem">): ThemePreference {
  try {
    return parseTheme(storage.getItem(appearanceKey));
  } catch {
    return "system";
  }
}

export function saveTheme(storage: Pick<Storage, "setItem">, preference: ThemePreference) {
  try {
    storage.setItem(appearanceKey, preference);
  } catch {
    // The caller still applies the selection in the current tab.
  }
}

export function changedTheme(event: Pick<StorageEvent, "key" | "newValue">) {
  if (event.key === appearanceKey || event.key === null) return parseTheme(event.newValue);
}

export function applyTheme(rule: CSSMediaRule, preference: ThemePreference) {
  rule.media.mediaText = themeQueries[preference];
}

// Update the stylesheet before painting, without changing React's server-rendered markup.
export const appearanceBootstrap = `
try {
  const preference = localStorage.getItem(${JSON.stringify(appearanceKey)});
  if (preference === "light" || preference === "dark") {
    const rule = document.getElementById(${JSON.stringify(appearanceStyleId)}).sheet.cssRules[0];
    rule.media.mediaText = ${JSON.stringify(themeQueries)}[preference];
  }
} catch {}
`;
