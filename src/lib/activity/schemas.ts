import { z } from "zod";

export const activityType = z.enum([
  "applicationSubmitted",
  "applicationApproved",
  "applicationRejected",
  "roleGranted",
  "roleRevoked",
  "memberRemoved",
  "emailSent",
  "countryAdminAppointed",
  "countryAdminRemoved",
  "accountCreated",
  "invited",
  "accountClaimed",
  "accountSuspended",
  "accountReinstated",
  "chapterCreated",
  "chapterUpdated",
  "chapterDeleted",
  "countryDeleted",
  "trainingPassed",
  "trainingExemptionGranted",
  "trainingExemptionRevoked",
  "inPersonTrainingConfirmed",
  "riderHandedOver",
  "superadminGranted",
  "superadminRemoved",
  "embedCreated",
  "embedUpdated",
  "embedDeleted",
]);
export type ActivityType = z.infer<typeof activityType>;

export const recordEventInput = z.object({
  userId: z.string().min(1),
  type: activityType,
  actorUserId: z.string().min(1).optional(),
  chapterId: z.string().min(1).optional(),
  passengerId: z.string().min(1).optional(),
  embedId: z.string().min(1).optional(),
  payload: z.record(z.string(), z.string().max(500)).optional(),
});
export type RecordEventInput = z.infer<typeof recordEventInput>;
