import { accounts } from "@/features/accounts";
import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { personProfiles } from "@/features/person-profiles";
import { rideRequests } from "@/features/ride-requests";
import { rides } from "@/features/rides";
import { DomainError, domainCode } from "@/lib/domain-error";
import { logger } from "@/lib/observability/logger";
import { deleteAccount } from "./delete-account";

jest.mock("@/features/accounts", () => ({
  accounts: { deleteUser: jest.fn(), revokeAppleSignIn: jest.fn() },
}));
jest.mock("@/features/admins", () => ({
  admins: {
    isLastSuperadmin: jest.fn(),
    releaseSuperadminBeforeDeletion: jest.fn(),
  },
}));
jest.mock("@/features/chapters", () => ({
  chapters: { listCountriesAdministeredBy: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembershipsOfUser: jest.fn(), changeMemberRole: jest.fn() },
}));
jest.mock("@/lib/observability/logger", () => ({
  logger: { warn: jest.fn() },
}));
jest.mock("@/features/passengers", () => ({
  passengers: {
    handRidersToTheirOwnAccounts: jest.fn(),
    removeOwnPassenger: jest.fn(),
    removeRidersWithoutAccount: jest.fn(),
    listPassengersManagedBy: jest.fn(),
    getOwnPassenger: jest.fn(),
  },
}));
jest.mock("@/features/rides", () => ({
  rides: { cancelUpcomingBookings: jest.fn(), giveUpPilotSeats: jest.fn() },
}));
jest.mock("@/features/ride-requests", () => ({
  rideRequests: { withdrawOpenRequests: jest.fn() },
}));
jest.mock("@/features/person-profiles", () => ({
  personProfiles: { listPhotoFilesOf: jest.fn(), purgePhotoFiles: jest.fn() },
}));

const order: string[] = [];
const REMOVE = { removeRiders: ["managed-greta"] };
const RUNS_NOTHING = { chapterIds: [], countryIds: [] };

beforeEach(() => {
  jest.clearAllMocks();
  order.length = 0;
  (membership.listMembershipsOfUser as jest.Mock).mockResolvedValue([]);
  (membership.changeMemberRole as jest.Mock).mockImplementation(async () => {
    order.push("promote");
  });
  (chapters.listCountriesAdministeredBy as jest.Mock).mockResolvedValue([]);
  (admins.isLastSuperadmin as jest.Mock).mockResolvedValue(false);
  (admins.releaseSuperadminBeforeDeletion as jest.Mock).mockImplementation(
    async () => {
      order.push("releaseSuperadmin");
    },
  );
  (passengers.handRidersToTheirOwnAccounts as jest.Mock).mockImplementation(
    async () => {
      order.push("handOver");
    },
  );
  (passengers.listPassengersManagedBy as jest.Mock).mockResolvedValue([
    { id: "managed-greta", userId: null },
    { id: "own-lena", userId: "daughter-lena" },
  ]);
  (passengers.getOwnPassenger as jest.Mock).mockResolvedValue({
    id: "own-lena",
  });
  (rides.cancelUpcomingBookings as jest.Mock).mockImplementation(async () => {
    order.push("cancel");
  });
  (rides.giveUpPilotSeats as jest.Mock).mockImplementation(async () => {
    order.push("leaveCrews");
  });
  (rideRequests.withdrawOpenRequests as jest.Mock).mockImplementation(
    async () => {
      order.push("withdraw");
    },
  );
  (personProfiles.listPhotoFilesOf as jest.Mock).mockResolvedValue([
    { id: "file-1", key: "files/1.webp" },
  ]);
  (passengers.removeRidersWithoutAccount as jest.Mock).mockImplementation(
    async () => {
      order.push("removeRiders");
    },
  );
  (accounts.revokeAppleSignIn as jest.Mock).mockImplementation(async () => {
    order.push("revokeApple");
  });
  (accounts.deleteUser as jest.Mock).mockImplementation(async () => {
    order.push("deleteUser");
  });
  (personProfiles.purgePhotoFiles as jest.Mock).mockImplementation(async () => {
    order.push("purge");
  });
});

describe("deleteAccount", () => {
  it("deletes only the riders that were confirmed, so one handed over meanwhile makes the delete fail", async () => {
    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(passengers.removeRidersWithoutAccount).toHaveBeenCalledWith(
      "daughter-lena",
      ["managed-greta"],
    );
  });

  it("removes the photos of the account and the riders it looked after", async () => {
    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(personProfiles.listPhotoFilesOf).toHaveBeenCalledWith({
      userIds: ["daughter-lena"],
      passengerIds: ["managed-greta"],
    });
    expect(personProfiles.purgePhotoFiles).toHaveBeenCalledWith([
      { id: "file-1", key: "files/1.webp" },
    ]);
    expect(order).toEqual([
      "handOver",
      "cancel",
      "leaveCrews",
      "withdraw",
      "removeRiders",
      "revokeApple",
      "releaseSuperadmin",
      "deleteUser",
      "purge",
    ]);
  });

  it("revokes signing in with Apple before the account and its tokens are gone", async () => {
    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(accounts.revokeAppleSignIn).toHaveBeenCalledWith("daughter-lena");
  });

  it("still deletes the account when Apple cannot be reached", async () => {
    (accounts.revokeAppleSignIn as jest.Mock).mockRejectedValue(
      new Error("Apple token revocation failed with 503"),
    );

    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(accounts.deleteUser).toHaveBeenCalledWith(
      "daughter-lena",
      RUNS_NOTHING,
    );
    expect(logger.warn).toHaveBeenCalled();
  });

  it("gives up the seats still ahead of every rider that goes with the account", async () => {
    await deleteAccount("daughter-lena", "admin-1", REMOVE);

    expect(rides.cancelUpcomingBookings).toHaveBeenCalledWith(
      ["managed-greta", "own-lena"],
      "admin-1",
    );
  });

  it("gives them up as the account itself when it leaves on its own", async () => {
    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(rides.cancelUpcomingBookings).toHaveBeenCalledWith(
      ["managed-greta", "own-lena"],
      "daughter-lena",
    );
  });

  it("takes a pilot off the rides still ahead, in the name of whoever deletes the account", async () => {
    await deleteAccount("daughter-lena", "admin-1", REMOVE);

    expect(rides.giveUpPilotSeats).toHaveBeenCalledWith(
      "daughter-lena",
      "admin-1",
    );
  });

  it("hands riders with their own account back to themselves before deleting", async () => {
    await deleteAccount("daughter-lena", "daughter-lena", REMOVE);

    expect(passengers.handRidersToTheirOwnAccounts).toHaveBeenCalledWith(
      "daughter-lena",
    );
  });

  it("erases the account's own rider row instead of handing it to a helper", async () => {
    await deleteAccount("user-1", "user-1", REMOVE);

    expect(passengers.removeOwnPassenger).toHaveBeenCalledWith("user-1");
  });

  it("refuses to take riders along that nobody chose to remove, and changes nothing", async () => {
    const run = deleteAccount("daughter-lena");
    expect(await run.catch(domainCode)).toBe("managesRiders");
    expect(passengers.handRidersToTheirOwnAccounts).not.toHaveBeenCalled();
    expect(rides.cancelUpcomingBookings).not.toHaveBeenCalled();
    expect(rides.giveUpPilotSeats).not.toHaveBeenCalled();
    expect(rideRequests.withdrawOpenRequests).not.toHaveBeenCalled();
    expect(passengers.removeRidersWithoutAccount).not.toHaveBeenCalled();
    expect(accounts.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses when the riders shown are not the riders it now manages", async () => {
    const run = deleteAccount("daughter-lena", "daughter-lena", {
      removeRiders: ["someone-else"],
    });
    expect(await run.catch(domainCode)).toBe("managesRiders");
    expect(accounts.deleteUser).not.toHaveBeenCalled();
  });

  it("deletes an account without riders without asking", async () => {
    (passengers.listPassengersManagedBy as jest.Mock).mockResolvedValue([]);
    await deleteAccount("user-1");
    expect(passengers.removeRidersWithoutAccount).not.toHaveBeenCalled();
    expect(accounts.deleteUser).toHaveBeenCalledWith("user-1", RUNS_NOTHING);
  });

  it("closes the account's open ride requests and those of riders going with it", async () => {
    await deleteAccount("daughter-lena", "admin-1", REMOVE);
    expect(rideRequests.withdrawOpenRequests).toHaveBeenCalledWith(
      {
        requesterUserId: "daughter-lena",
        passengerIds: ["managed-greta", "own-lena"],
      },
      "admin-1",
    );
  });
});

describe("deleting an admin's account", () => {
  beforeEach(() => {
    (passengers.listPassengersManagedBy as jest.Mock).mockResolvedValue([]);
    (membership.listMembershipsOfUser as jest.Mock).mockResolvedValue([
      { chapterId: "chapter-berlin", roles: ["pilot", "admin"] },
      { chapterId: "chapter-hamburg", roles: ["pilot"] },
    ]);
    (chapters.listCountriesAdministeredBy as jest.Mock).mockResolvedValue([
      "country-de",
    ]);
  });

  it("passes on only the places the person administered", async () => {
    await deleteAccount("admin-tom");

    expect(accounts.deleteUser).toHaveBeenCalledWith("admin-tom", {
      chapterIds: ["chapter-berlin"],
      countryIds: ["country-de"],
    });
  });

  it("makes the successor an admin before anything is given up", async () => {
    await deleteAccount("admin-tom", "admin-tom", {
      successors: [{ chapterId: "chapter-berlin", userId: "pilot-anna" }],
    });

    expect(membership.changeMemberRole).toHaveBeenCalledWith({
      chapterId: "chapter-berlin",
      userId: "pilot-anna",
      actorUserId: "admin-tom",
      change: "promote",
    });
    expect(order[0]).toBe("promote");
  });

  it("keeps the account when the successor has left the chapter", async () => {
    (membership.changeMemberRole as jest.Mock).mockRejectedValue(
      new DomainError("notChapterMember"),
    );
    const run = deleteAccount("admin-tom", "admin-tom", {
      successors: [{ chapterId: "chapter-berlin", userId: "pilot-anna" }],
    });

    expect(await run.catch(domainCode)).toBe("notChapterMember");
    expect(admins.releaseSuperadminBeforeDeletion).not.toHaveBeenCalled();
    expect(accounts.deleteUser).not.toHaveBeenCalled();
  });

  it("keeps the last superadmin and changes nothing", async () => {
    (admins.isLastSuperadmin as jest.Mock).mockResolvedValue(true);
    const run = deleteAccount("admin-tom", "admin-tom", {
      successors: [{ chapterId: "chapter-berlin", userId: "pilot-anna" }],
    });

    expect(await run.catch(domainCode)).toBe("lastSuperadmin");
    expect(membership.changeMemberRole).not.toHaveBeenCalled();
    expect(rides.cancelUpcomingBookings).not.toHaveBeenCalled();
    expect(accounts.deleteUser).not.toHaveBeenCalled();
  });
});
