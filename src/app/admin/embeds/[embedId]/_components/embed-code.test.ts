import { embedCode, highlightedLines } from "./embed-code";

const ORIGIN = "https://cwa.example";

describe("embedCode", () => {
  it("marks the auto variant and loads the script", () => {
    const { auto } = embedCode(ORIGIN, "embed123", "Homepage");
    expect(auto).toContain('src="https://cwa.example/embed/embed123"');
    expect(auto).toContain(" data-cwa-embed ");
    expect(auto).toContain(
      '<script src="https://cwa.example/embed.js" async></script>',
    );
  });

  it("keeps the fixed variant free of the script and its marker", () => {
    const { fixed } = embedCode(ORIGIN, "embed123", "Homepage");
    expect(fixed).not.toContain("script");
    expect(fixed).not.toContain("data-cwa-embed");
    expect(fixed).toContain('height="800"');
  });

  it("cannot be broken out of by the name", () => {
    const { auto, fixed } = embedCode(
      ORIGIN,
      "embed123",
      '"><script>alert(1)</script>&',
    );
    for (const code of [auto, fixed]) {
      expect(code).not.toContain("<script>alert");
      expect(code).toContain(
        'title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&amp;"',
      );
    }
  });
});

describe("highlightedLines", () => {
  const textOf = (code: string) =>
    highlightedLines(code)
      .map((line) => line.map((token) => token.text).join(""))
      .join("\n");

  it("shows the same code, only wrapped differently", () => {
    const { auto, fixed } = embedCode(
      ORIGIN,
      "embed123",
      'Fahrten > "Süd" = 1',
    );
    for (const code of [auto, fixed])
      expect(textOf(code).replace(/\s+/g, "")).toBe(code.replace(/\s+/g, ""));
  });

  it("puts long attribute lists on their own lines and keeps short tags whole", () => {
    const lines = textOf(embedCode(ORIGIN, "embed123", "Homepage").auto).split(
      "\n",
    );
    expect(lines[0]).toBe("<iframe");
    expect(lines).toContain("  data-cwa-embed");
    expect(lines.at(-2)).toBe("></iframe>");
    expect(lines.at(-1)).toBe(
      '<script src="https://cwa.example/embed.js" async></script>',
    );
  });
});
