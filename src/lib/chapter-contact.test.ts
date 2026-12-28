import { chapterContact } from "@/lib/chapter-contact";

const anke = { userId: "anke", name: "Anke", phoneNumber: "+491627120125" };
const ole = { userId: "ole", name: "Ole", phoneNumber: "+4520123456" };
const base = {
  chapterName: "Teglporten",
  phoneNumber: null,
  adminPhones: [anke, ole],
};

describe("chapterContact", () => {
  it("prefers the chapter's own number", () =>
    expect(chapterContact({ ...base, phoneNumber: "+4530123456" })).toEqual({
      name: "Teglporten",
      phoneNumber: "+4530123456",
    }));

  it("stands in with the first admin's number", () =>
    expect(chapterContact(base)).toEqual({
      name: "Anke",
      phoneNumber: "+491627120125",
    }));

  it("never tells an admin to ring themself", () => {
    expect(chapterContact({ ...base, viewerId: "anke" })?.name).toBe("Ole");
    expect(
      chapterContact({ ...base, adminPhones: [anke], viewerId: "anke" }),
    ).toBeNull();
  });

  it("answers null when nobody has a number", () =>
    expect(chapterContact({ ...base, adminPhones: [] })).toBeNull());
});
