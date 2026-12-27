import type { ReportSummary } from "../facade";

type ReportedParties = Pick<
  ReportSummary,
  "reportedUser" | "reportedPassenger"
>;

export const reportedName = (
  { reportedUser, reportedPassenger }: ReportedParties,
  fallback: string,
) =>
  reportedPassenger
    ? `${reportedPassenger.firstName} ${reportedPassenger.lastName}`.trim()
    : (reportedUser?.name ?? fallback);
