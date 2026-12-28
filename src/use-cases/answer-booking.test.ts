import { passengers } from "@/features/passengers";
import { profile } from "@/features/profile";
import { rides } from "@/features/rides";
import { domainCode } from "@/lib/domain-error";
import { answerBooking, bookingAnswerView } from "@/use-cases/answer-booking";

jest.mock("@/features/passengers", () => ({
  passengers: {
    getPassenger: jest.fn(),
    isAccountOf: jest.requireActual("@/features/passengers/facade").isAccountOf,
  },
}));
jest.mock("@/features/profile", () => ({
  profile: { isLockedOut: jest.fn(async () => false) },
}));
jest.mock("@/features/rides", () => ({
  rides: { getBooking: jest.fn(), answerBooking: jest.fn() },
}));

const getPassenger = passengers.getPassenger as jest.Mock;
const getBooking = rides.getBooking as jest.Mock;
const record = rides.answerBooking as jest.Mock;

const NOW = new Date("2026-10-20T08:00:00Z");
const BOOKING = {
  passengerId: "passenger-1",
  state: "awaiting",
  startsAt: new Date("2026-10-27T08:00:00Z"),
  endsAt: new Date("2026-10-27T10:00:00Z"),
  chapterName: "München",
  timeZone: "Europe/Berlin",
  place: "Sonnenhof",
  bothWays: false,
};
const link = (userId: string) => ({ entryId: "entry-1", userId });
const codeOf = (run: Promise<unknown>) => run.then(() => null, domainCode);

beforeEach(() => {
  jest.clearAllMocks();
  getBooking.mockResolvedValue(BOOKING);
  record.mockResolvedValue(true);
  getPassenger.mockResolvedValue({
    id: "passenger-1",
    firstName: "Erna",
    lastName: "Huber",
    userId: "rider-1",
    managedByUserId: "carer-1",
    phoneNumber: "+49 89 1",
    dateOfBirth: new Date("1940-01-01"),
  });
});

it.each(["rider-1", "carer-1"])("lets %s answer", async (userId) => {
  expect(await answerBooking(link(userId), "accepted", NOW)).toBe(true);
  expect(record).toHaveBeenCalledWith("entry-1", "accepted", userId, NOW);
});

it("turns away an account that no longer speaks for the rider", async () => {
  expect(await codeOf(answerBooking(link("carer-old"), "declined", NOW))).toBe(
    "unknownPassenger",
  );
  expect(await bookingAnswerView(link("carer-old"), NOW)).toBeNull();
  expect(record).not.toHaveBeenCalled();
});

it("turns away a banned account that still looks after the rider", async () => {
  (profile.isLockedOut as jest.Mock).mockResolvedValue(true);
  expect(await bookingAnswerView(link("carer-1"), NOW)).toBeNull();
  expect(await codeOf(answerBooking(link("carer-1"), "accepted", NOW))).toBe(
    "unknownPassenger",
  );
  expect(record).not.toHaveBeenCalled();
  (profile.isLockedOut as jest.Mock).mockResolvedValue(false);
});

it.each([
  ["no such seat", null],
  ["a seat an admin took back", { ...BOOKING, state: "gone" }],
])("shows and answers nothing for %s", async (_, booking) => {
  getBooking.mockResolvedValue(booking);
  expect(await bookingAnswerView(link("rider-1"), NOW)).toBeNull();
  expect(await codeOf(answerBooking(link("rider-1"), "accepted", NOW))).toBe(
    "unknownPassenger",
  );
  expect(getPassenger).not.toHaveBeenCalled();
});

it("shows a first name and the ride, and nothing else about the rider", async () => {
  expect(await bookingAnswerView(link("carer-1"), NOW)).toEqual({
    state: "awaiting",
    riderFirstName: "Erna",
    own: false,
    startsAt: BOOKING.startsAt,
    endsAt: BOOKING.endsAt,
    chapterName: "München",
    timeZone: "Europe/Berlin",
    place: "Sonnenhof",
    bothWays: false,
  });
  expect((await bookingAnswerView(link("rider-1"), NOW))?.own).toBe(true);
});
