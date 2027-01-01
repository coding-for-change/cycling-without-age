import type { RosterAttendanceName } from "./schemas";

export const BOOKING_ANSWERS = ["accepted", "declined"] as const;
export type BookingAnswerName = (typeof BOOKING_ANSWERS)[number];

export type AnswerStanding = "accepted" | "awaiting";

/**
 * Where a seat an admin booked stands with the rider. Only a booking that asked
 * has a standing, and an answer nobody gave is no longer awaited afterwards.
 */
export const answerStanding = (
  seat: {
    attendance: RosterAttendanceName;
    answerRequested: boolean;
    answer: BookingAnswerName | null;
  },
  over = false,
): AnswerStanding | null => {
  if (seat.attendance !== "booked" || !seat.answerRequested) return null;
  if (seat.answer === "accepted") return "accepted";
  return over ? null : "awaiting";
};
