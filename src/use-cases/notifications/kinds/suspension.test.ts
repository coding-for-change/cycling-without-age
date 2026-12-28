import { getEmailStrings } from "@/emails/strings";
import { profile } from "@/features/profile";
import {
  accountReinstated,
  accountSuspended,
} from "@/use-cases/notifications/kinds/suspension";

jest.mock("@/features/profile", () => ({
  profile: { getSuspension: jest.fn() },
}));

const event = {
  type: "account.suspended" as const,
  userId: "person",
  actorUserId: "admin",
};

it("tells the person, with the admin's note and how to object", async () => {
  (profile.getSuspension as jest.Mock).mockResolvedValue({
    note: "You kept writing at night.",
  });
  expect(await accountSuspended.recipients(event)).toEqual(["person"]);

  const params = await accountSuspended.params(event);
  expect(JSON.stringify(params)).not.toContain("night");

  const message = accountSuspended.message(
    await accountSuspended.hydrate!(params),
    getEmailStrings("en"),
    "en",
  );
  expect(message.note?.text).toBe("You kept writing at night.");
  expect(message.body).toContain("If you think this was a mistake");
});

it("goes by mail always, because nothing else reaches a shut account", () => {
  for (const kind of [accountSuspended, accountReinstated])
    expect(kind.policy).toEqual({
      push: false,
      email: "always",
      optional: false,
    });
});
