import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { findFlaggedWord, hasFlaggedWord } from "@/lib/content-filter";
import { FLAGGED_WORDS } from "@/lib/content-filter/words";

describe("what is flagged", () => {
  it("names the word as it was written", () => {
    expect(findFlaggedWord("You are a CUNT, honestly")).toBe("CUNT");
    expect(findFlaggedWord("Du **Hurensohn**!")).toBe("Hurensohn");
  });

  it("reads letters that are typed as two characters", () => {
    expect(hasFlaggedWord("hurensöhne".normalize("NFD"))).toBe(true);
  });

  it("holds single words only, since a phrase would never match", () => {
    expect(FLAGGED_WORDS.length).toBeGreaterThan(0);
    for (const word of FLAGGED_WORDS) expect(word).toMatch(/^[\p{L}\p{M}]+$/u);
  });
});

describe("what is left alone", () => {
  it.each([
    ["nothing", ""],
    ["a longer word around a flagged one", "Scunthorpe, Negerländchen"],
    ["a typo", "cuntry roads, hurensonh"],
    ["everyday swearing", "Shit, so ein Mist, for helvede, fan också"],
  ])("ignores %s", (_label, text) => {
    expect(findFlaggedWord(text)).toBeNull();
  });

  it.each([
    ["Danish: end, kiss, nods, subject, cute", "slut kys nikker fag nutte"],
    ["Swedish: curve, trance; and the name Peder", "kurva transen Peder"],
    ["Dutch: to rent, to ignore", "huren negeren"],
    ["Croatian: to fall, again", "spasti paki"],
    ["German: slow-release tablets, poor thing", "Retard armes Luder"],
    ["English: dam, chink in the armour, Maine Coon", "dyke chink coon"],
    ["the folk dance, and Spanish: hour", "hora"],
    ["German without umlauts: to hear", "hoer hoeren"],
  ])("knows harmless words of other languages (%s)", (_label, text) => {
    expect(findFlaggedWord(text)).toBeNull();
  });
});

describe("our own texts", () => {
  const textsIn = (folder: string) =>
    readdirSync(join(process.cwd(), folder), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && /\.(json|mdx?)$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .filter((file) => !file.includes("messages/filter/"));

  it.each(["src/messages", "docs"])("raise no alarm in %s", (folder) => {
    const files = textsIn(folder);
    expect(files.length).toBeGreaterThan(10);

    const alarms = files.flatMap((file) => {
      const word = findFlaggedWord(readFileSync(file, "utf8"));
      return word ? [`${file}: ${word}`] : [];
    });
    expect(alarms).toEqual([]);
  });
});
