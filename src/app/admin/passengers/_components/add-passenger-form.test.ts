import { schemaOf, type AddPassengerFieldErrors } from "./add-passenger-form";

const errors: AddPassengerFieldErrors = {
  firstName: "first",
  lastName: "last",
  birthDate: "birthday",
  birthDateRange: "range",
  gender: "gender",
  contact: "contact",
  helperName: "helperName",
  helperRelationship: "relationship",
  helperContact: "helperContact",
  tooLong: "long",
};
const schema = schemaOf("DE", errors);

const values = {
  firstName: "Inge",
  lastName: "Holm",
  birthDate: "1939-07-30",
  gender: "female",
  contact: "",
  withHelper: false,
  helperName: "",
  helperRelationship: "",
  helperContact: "",
  needsWheelchairBike: false,
  riderNote: "",
};

const messagesOf = (input: Record<string, unknown>) => {
  const result = schema.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      );
};

describe("add passenger form", () => {
  it("accepts a resident with no contact and no helper", () => {
    expect(schema.safeParse(values).success).toBe(true);
  });

  it("still checks a contact that was typed", () => {
    expect(messagesOf({ ...values, contact: "not a contact" })).toEqual({
      contact: "contact",
    });
    expect(
      schema.safeParse({ ...values, contact: "inge@example.com" }).success,
    ).toBe(true);
  });

  it("names every missing field at once, with its own message", () => {
    expect(
      messagesOf({
        ...values,
        firstName: " ",
        lastName: "",
        birthDate: "",
        gender: undefined,
        contact: "nope",
      }),
    ).toEqual({
      firstName: "first",
      lastName: "last",
      birthDate: "birthday",
      gender: "gender",
      contact: "contact",
    });
  });

  it("checks the helper's fields on the first submit too", () => {
    expect(
      messagesOf({
        ...values,
        firstName: "",
        gender: undefined,
        withHelper: true,
      }),
    ).toEqual({
      firstName: "first",
      gender: "gender",
      helperName: "helperName",
      helperRelationship: "relationship",
      helperContact: "helperContact",
    });
  });

  it("refuses a birthday before 1900 or in the future", () => {
    expect(messagesOf({ ...values, birthDate: "1899-12-31" })).toEqual({
      birthDate: "range",
    });
    expect(messagesOf({ ...values, birthDate: "2999-01-01" })).toEqual({
      birthDate: "range",
    });
  });

  it("never lets Zod's own wording through", () => {
    expect(messagesOf({ ...values, gender: "unknown" })).toEqual({
      gender: "gender",
    });
  });
});
