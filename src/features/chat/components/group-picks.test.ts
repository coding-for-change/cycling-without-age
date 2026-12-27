import type { GroupCandidateView, PersonSuggestion } from "../actions";
import {
  allPicked,
  followsLabels,
  matchingName,
  pickGroup,
  pickOne,
  rolePresets,
} from "./group-picks";

const person = (
  userId: string,
  name: string,
  roles: GroupCandidateView["roles"],
): GroupCandidateView => ({
  userId,
  name,
  avatarSvg: `<svg id="${userId}" />`,
  subtitle: null,
  roles,
});

const anke = person("anke", "Anke Admin", ["admin"]);
const piet = person("piet", "Piet Pilot", ["pilot"]);
const malou = person("malou", "Malou Multi", ["pilot", "admin"]);
const peter = person("peter", "Peter Passenger", ["passenger"]);
const people = [anke, malou, peter, piet];

const suggestion = ({ userId, name, avatarSvg }: GroupCandidateView) => ({
  userId,
  name,
  avatarSvg,
  subtitle: null,
});
const ids = (members: PersonSuggestion[]) => members.map((m) => m.userId);

describe("rolePresets", () => {
  it("offers everyone first, then each role in pilot, admin, passenger order", () => {
    expect(
      rolePresets(people).map(({ key, group }) => [key, ids(group)]),
    ).toEqual([
      ["everyone", ["anke", "malou", "peter", "piet"]],
      ["pilot", ["malou", "piet"]],
      ["admin", ["anke", "malou"]],
      ["passenger", ["peter"]],
    ]);
  });

  it("leaves out a role nobody holds", () => {
    expect(rolePresets([piet]).map((preset) => preset.key)).toEqual([
      "everyone",
      "pilot",
    ]);
  });

  it("offers nothing for an empty chapter", () => {
    expect(rolePresets([])).toEqual([]);
  });
});

describe("pickGroup", () => {
  it("adds everyone of a role who is not picked yet, keeping the order", () => {
    const next = pickGroup([suggestion(piet)], [malou, piet], true);

    expect(ids(next)).toEqual(["piet", "malou"]);
    expect(next[1]).toEqual(suggestion(malou));
  });

  it("removes the whole role, also someone who holds a second role", () => {
    const members = [anke, malou, peter].map(suggestion);

    expect(ids(pickGroup(members, [anke, malou], false))).toEqual(["peter"]);
  });

  it("keeps someone picked by hand who is not in the role", () => {
    expect(ids(pickGroup([suggestion(peter)], [anke, malou], true))).toEqual([
      "peter",
      "anke",
      "malou",
    ]);
  });
});

describe("pickOne", () => {
  it("adds and removes one person", () => {
    const added = pickOne([], piet, true);
    expect(ids(added)).toEqual(["piet"]);
    expect(pickOne(added, piet, false)).toEqual([]);
  });

  it("never adds the same person twice", () => {
    expect(ids(pickOne([suggestion(piet)], piet, true))).toEqual(["piet"]);
  });
});

describe("allPicked", () => {
  it("is true only when every person of the group is picked", () => {
    const members = [anke, malou].map(suggestion);

    expect(allPicked(members, [anke, malou])).toBe(true);
    expect(allPicked(members, [malou, piet])).toBe(false);
  });
});

describe("matchingName", () => {
  it("finds a name by any part of it, ignoring case and outer spaces", () => {
    expect(ids(matchingName(people, "  PILOT "))).toEqual(["piet"]);
    expect(ids(matchingName(people, "ma"))).toEqual(["malou"]);
  });

  it("shows everyone while the filter is empty", () => {
    expect(matchingName(people, "   ")).toBe(people);
  });

  it("shows nobody when no name matches", () => {
    expect(matchingName(people, "zz")).toEqual([]);
  });
});

describe("followsLabels", () => {
  it("names the role a group follows", () => {
    const labels = followsLabels({
      followsPilot: "All pilots",
      followsAdmin: "All admins",
      followsPassenger: "All passengers",
      rolePilot: "Pilots",
      roleAdmin: "Admins",
      rolePassenger: "Passengers",
      followsPilotHint: "",
      followsAdminHint: "",
      followsPassengerHint: "",
    });

    expect(labels).toEqual({
      pilot: "All pilots",
      admin: "All admins",
      passenger: "All passengers",
    });
  });
});
