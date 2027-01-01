const AUTO_START_HEIGHT = 600;
const FIXED_HEIGHT = 800;

const escapeAttribute = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

export const embedPageUrl = (origin: string, id: string) =>
  `${origin}/embed/${encodeURIComponent(id)}`;

const frame = (src: string, title: string, height: number, marker: string) =>
  `<iframe src="${escapeAttribute(src)}"${marker} title="${escapeAttribute(title)}" loading="lazy" width="100%" height="${height}" style="border:0;width:100%"></iframe>`;

export function embedCode(origin: string, id: string, title: string) {
  const src = embedPageUrl(origin, id);
  return {
    auto: [
      frame(src, title, AUTO_START_HEIGHT, " data-cwa-embed"),
      `<script src="${escapeAttribute(`${origin}/embed.js`)}" async></script>`,
    ].join("\n"),
    fixed: frame(src, title, FIXED_HEIGHT, ""),
  };
}

export type CodeToken = {
  kind: "tag" | "name" | "value" | "plain";
  text: string;
};

const TOKEN = /<\/?[a-z]+|\s[a-z-]+(?:="[^"]*")?|>/g;
const INLINE_ATTRIBUTES = 2;

const attributeTokens = (text: string): CodeToken[] => {
  const equals = text.indexOf("=");
  if (equals < 0) return [{ kind: "name", text }];
  return [
    { kind: "name", text: text.slice(0, equals) },
    { kind: "plain", text: "=" },
    { kind: "value", text: text.slice(equals + 1) },
  ];
};

export function highlightedLines(code: string): CodeToken[][] {
  return code.split("\n").flatMap((element) => {
    const parts = element.match(TOKEN) ?? [];
    const stacked =
      parts.filter((part) => /^\s/.test(part)).length > INLINE_ATTRIBUTES;
    const lines: CodeToken[][] = [[]];
    let opened = true;
    for (const part of parts) {
      if (/^\s/.test(part)) {
        const tokens = attributeTokens(part.trim());
        if (stacked) lines.push([{ kind: "plain", text: "  " }, ...tokens]);
        else lines.at(-1)!.push({ kind: "plain", text: " " }, ...tokens);
      } else {
        if (part === ">" && stacked && opened) {
          lines.push([]);
          opened = false;
        }
        lines.at(-1)!.push({ kind: "tag", text: part });
      }
    }
    return lines;
  });
}
