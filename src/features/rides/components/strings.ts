import { answerStanding } from "../booking-answer";
import type { SeatAnswer } from "./answer-badge";
import type { Dictionary } from "@/lib/i18n";

export const rideErrors = (dict: Dictionary) => ({
  ...dict.common.errors,
  ...dict.rides.errors,
});

export const rideDetailStrings = (dict: Dictionary) => {
  const { detail, schedule, errors, when, people } = dict.rides;
  return {
    ...detail,
    ...dict.common.field,
    date: when.date,
    capacity: schedule.capacity,
    chapterLocation: schedule.chapterLocation,
    eventTitle: schedule.eventTitle,
    map: schedule.mapLabel,
    mapUnavailable: schedule.mapUnavailable,
    pilots: people.pilots.label,
    full: errors.rideFull,
    place: { ...dict.common.address, ...detail.place },
  };
};

export const rideHistoryStrings = (dict: Dictionary) => {
  const { history } = dict.rides;
  const { someone, nothing, change, fields } = dict.admin.history;
  return {
    ...history,
    someone,
    nothing,
    change,
    fields: { ...history.fields, description: fields.description },
  };
};

export type RideHistoryStrings = ReturnType<typeof rideHistoryStrings>;
export type RideErrors = ReturnType<typeof rideErrors>;
export type RideDetailStrings = ReturnType<typeof rideDetailStrings>;

export const rideDayErrors = (dict: Dictionary) => ({
  ...dict.common.errors,
  ...dict.rides.execution.errors,
});

export const seatAnswer = (
  dict: Dictionary,
  seat: Parameters<typeof answerStanding>[0],
  over: boolean,
): SeatAnswer | null => {
  const value = answerStanding(seat, over);
  return value ? { value, label: dict.rides.answer[value] } : null;
};

export const riderListStrings = (
  dict: Dictionary,
  contact: {
    call?: string;
    bookedBy?: string;
    wheelchair?: string;
    note?: string;
  } = {},
) => {
  const day = dict.rides.execution;
  return {
    walkUpBadge: day.walkUp.badge,
    removeWalkUp: day.removeWalkUp,
    removed: day.walkUp.removed,
    removeTitle: day.walkUp.removeTitle,
    removeBody: day.walkUp.removeBody,
    removeConfirm: day.walkUp.removeConfirm,
    cancel: day.walkUp.keep,
    ...contact,
    errors: rideDayErrors(dict),
  };
};

export const walkUpStrings = (dict: Dictionary) => {
  const { walkUp, addWalkUp, addWalkUpHint } = dict.rides.execution;
  return {
    open: addWalkUp,
    hint: addWalkUpHint,
    title: walkUp.title,
    body: walkUp.body,
    firstName: walkUp.firstName,
    lastName: walkUp.lastName,
    submit: walkUp.submit,
    submitting: walkUp.submitting,
    added: walkUp.added,
    errors: rideDayErrors(dict),
  };
};

export const debriefStrings = (dict: Dictionary) => ({
  ...dict.rides.execution.debrief,
  errors: rideDayErrors(dict),
});
