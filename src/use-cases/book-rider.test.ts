import { passengers } from "@/features/passengers";
import { rides } from "@/features/rides";
import { bookRider } from "@/use-cases/book-rider";

jest.mock("@/features/passengers", () => ({
  passengers: {
    getPassenger: jest.fn(),
    isAccountOf: jest.requireActual("@/features/passengers/facade").isAccountOf,
  },
}));
jest.mock("@/features/rides", () => ({
  rides: { bookRider: jest.fn() },
}));

const getPassenger = passengers.getPassenger as jest.Mock;

const RIDE = {
  id: "ride-1",
  chapterId: "chapter-muenchen",
  trishawIds: [],
};

const RIDER = {
  id: "p-1",
  chapterId: "chapter-muenchen",
  userId: "rider-1",
  managedByUserId: "carer-1",
};

beforeEach(() => {
  jest.clearAllMocks();
});

it("books a rider of the ride's own chapter", async () => {
  getPassenger.mockResolvedValue(RIDER);
  await bookRider(RIDE, "p-1", "user-admin");
  expect(rides.bookRider).toHaveBeenCalledWith("ride-1", "p-1", "user-admin", {
    position: undefined,
    asks: true,
  });
});

it.each(["rider-1", "carer-1"])(
  "does not ask %s about a seat they booked themselves",
  async (actor) => {
    getPassenger.mockResolvedValue(RIDER);
    await bookRider(RIDE, "p-1", actor);
    expect(rides.bookRider).toHaveBeenCalledWith("ride-1", "p-1", actor, {
      position: undefined,
      asks: false,
    });
  },
);

it("refuses a rider of another chapter", async () => {
  getPassenger.mockResolvedValue({ id: "p-1", chapterId: "chapter-hamburg" });
  await expect(bookRider(RIDE, "p-1", "user-admin")).rejects.toThrow(
    "riderNotInChapter",
  );
  expect(rides.bookRider).not.toHaveBeenCalled();
});

it("refuses a rider who is not there", async () => {
  getPassenger.mockResolvedValue(null);
  await expect(bookRider(RIDE, "p-1", "user-admin")).rejects.toThrow(
    "unknownPassenger",
  );
});
