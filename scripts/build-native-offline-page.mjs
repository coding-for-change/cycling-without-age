import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { icons } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const SOURCE_DIR = "native/offline-page";
const WEB_DIR = process.env.CAPACITOR_WEB_DIR ?? "native/build";

const GLOBALS_CSS = "src/app/globals.css";
const MESSAGES_DIR = "src/messages/app";
const FALLBACK_LOCALE = "en";
const MESSAGE_NAMESPACE = "nativeOffline";
const TOKENS = [
  "--canvas",
  "--ink",
  "--ink-soft",
  "--mint",
  "--red",
  "--red-hover",
];
const LOGOS = {
  "logo.png": "public/logo.png",
  "logo-dark.png": "docs/logo/logo-dark.png",
};

function fail(problem) {
  console.error(`native offline page: ${problem}`);
  process.exit(1);
}

function appUrlFromCapacitorConfig() {
  const config = process.env.CAPACITOR_CONFIG;
  if (!config)
    fail(
      "CAPACITOR_CONFIG is not set. Run `npx cap sync` or `npx cap copy`, which run this script with it.",
    );
  const url = JSON.parse(config).server?.url;
  if (!url)
    fail(
      "capacitor.config.ts has no server.url, so the page would not know where to reconnect.",
    );
  return new URL(url).href;
}

function messagesByLocale() {
  const locales = readdirSync(MESSAGES_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => basename(file, ".json"));
  const messages = Object.fromEntries(
    locales.map((locale) => {
      const all = JSON.parse(
        readFileSync(join(MESSAGES_DIR, `${locale}.json`), "utf8"),
      );
      if (!all[MESSAGE_NAMESPACE])
        fail(
          `${MESSAGES_DIR}/${locale}.json has no "${MESSAGE_NAMESPACE}" messages.`,
        );
      return [locale, all[MESSAGE_NAMESPACE]];
    }),
  );
  if (!messages[FALLBACK_LOCALE])
    fail(`${MESSAGES_DIR}/${FALLBACK_LOCALE}.json is missing.`);
  return messages;
}

function customProperties(css, selector) {
  const start = css.indexOf(`\n${selector} {`);
  if (start === -1) fail(`${GLOBALS_CSS} has no \`${selector}\` block.`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name,
      value.trim(),
    ]),
  );
}

function declarations(properties, indent) {
  return TOKENS.filter((token) => properties[token])
    .map((token) => `${indent}${token}: ${properties[token]};`)
    .join("\n");
}

function tokensCss() {
  const css = readFileSync(GLOBALS_CSS, "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const light = customProperties(css, ":root");
  const dark = customProperties(css, ".dark");
  const missing = TOKENS.filter((token) => !light[token]);
  if (missing.length)
    fail(`${GLOBALS_CSS} :root no longer defines ${missing.join(", ")}.`);

  return [
    ":root {",
    declarations(light, "  "),
    "}",
    "",
    "@media (prefers-color-scheme: dark) {",
    "  :root {",
    declarations(dark, "    "),
    "  }",
    "}",
  ].join("\n");
}

function offlineConfigJs(appUrl) {
  const config = {
    appUrl,
    fallbackLocale: FALLBACK_LOCALE,
    messages: messagesByLocale(),
  };
  const json = JSON.stringify(config, null, 2).replaceAll("<", "\\u003c");
  return `window.CWA_OFFLINE_PAGE = ${json};`;
}

function pngDataUrl(path) {
  return `data:image/png;base64,${readFileSync(path).toString("base64")}`;
}

function readSource(name) {
  return readFileSync(join(SOURCE_DIR, name), "utf8").trim();
}

function inlining(name, content) {
  if (name.endsWith(".css"))
    return {
      reference: `<link rel="stylesheet" href="${name}" />`,
      inlined: `<style>\n${content}\n</style>`,
    };
  if (name.endsWith(".js"))
    return {
      reference: `<script src="${name}"></script>`,
      inlined: `<script>\n${content}\n</script>`,
    };
  return { reference: `="${name}"`, inlined: `="${content}"` };
}

const ICON_PLACEHOLDER = /<i\s([^>]*)><\/i>/g;
const ATTRIBUTE = /([\w-]+)="([^"]*)"/g;

function lucideIcon(attributes) {
  const {
    "data-icon": name,
    class: className,
    ...props
  } = Object.fromEntries(
    [...attributes.matchAll(ATTRIBUTE)].map(([, key, value]) => [key, value]),
  );
  if (!Object.hasOwn(icons, name ?? ""))
    fail(
      `${SOURCE_DIR}/index.html asks for the icon "${name}", which lucide-react does not have.`,
    );
  return renderToStaticMarkup(
    createElement(icons[name], { className, ...props }),
  );
}

function withIcons(html) {
  const page = html.replaceAll(ICON_PLACEHOLDER, (_, attributes) =>
    lucideIcon(attributes),
  );
  if (page.includes("data-icon="))
    fail(
      `${SOURCE_DIR}/index.html has an icon that is not written as <i data-icon="…"></i>.`,
    );
  return page;
}

const EXTERNAL_REFERENCES = ['rel="stylesheet"', "<script src=", '.png"'];

function inlineEverything(html, files) {
  let page = withIcons(html);
  for (const [name, content] of Object.entries(files)) {
    const { reference, inlined } = inlining(name, content);
    if (!page.includes(reference))
      fail(`${SOURCE_DIR}/index.html never refers to "${name}".`);
    page = page.replaceAll(reference, () => inlined);
  }
  const leftover = EXTERNAL_REFERENCES.find((marker) => page.includes(marker));
  if (leftover)
    fail(
      `${SOURCE_DIR}/index.html still loads a file that is not built (${leftover}). The page must stay one file.`,
    );
  return page;
}

const appUrl = appUrlFromCapacitorConfig();

const files = {
  "tokens.css": tokensCss(),
  "offline.css": readSource("offline.css"),
  "offline-config.js": offlineConfigJs(appUrl),
  "offline.js": readSource("offline.js"),
  ...Object.fromEntries(
    Object.entries(LOGOS).map(([name, path]) => [name, pngDataUrl(path)]),
  ),
};

mkdirSync(WEB_DIR, { recursive: true });
writeFileSync(
  join(WEB_DIR, "index.html"),
  inlineEverything(readSource("index.html"), files) + "\n",
);

console.log(`native offline page: built for ${appUrl}`);
