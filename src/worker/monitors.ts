import { withMonitor } from "@sentry/node";
import type { MonitorConfig } from "@sentry/core";
import { worker as workerMetrics } from "@/lib/observability/metrics";

const TIMEZONE = "UTC";
const MINUTE_MS = 60_000;

const daily = (cron: string) =>
  ({
    schedule: { type: "crontab", value: cron },
    checkinMargin: 10,
    maxRuntime: 30,
    failureIssueThreshold: 1,
    recoveryThreshold: 1,
    timezone: TIMEZONE,
  }) as const;

export const MONITORS = {
  sweep: {
    schedule: { type: "interval", value: 1, unit: "minute" },
    checkinMargin: 2,
    maxRuntime: 5,
    failureIssueThreshold: 3,
    recoveryThreshold: 1,
    timezone: TIMEZONE,
  },
  "ride-sweep": {
    schedule: { type: "interval", value: 5, unit: "minute" },
    checkinMargin: 5,
    maxRuntime: 5,
    failureIssueThreshold: 2,
    recoveryThreshold: 1,
    timezone: TIMEZONE,
  },
  "prune-devices": daily("0 4 * * *"),
  "prune-chat": daily("0 3 * * *"),
  "prune-training-uploads": daily("30 3 * * *"),
  "prune-reports": daily("30 4 * * *"),
} satisfies Record<string, MonitorConfig>;

export type MaintenanceName = keyof typeof MONITORS;

export const MAINTENANCE_NAMES = Object.keys(MONITORS) as MaintenanceName[];

export const isMaintenance = (name: string): name is MaintenanceName =>
  name in MONITORS;

export function schedulerOptions(name: MaintenanceName) {
  const { schedule } = MONITORS[name];
  return schedule.type === "crontab"
    ? { pattern: schedule.value, tz: TIMEZONE }
    : { every: schedule.value * MINUTE_MS, tz: TIMEZONE };
}

const reportsCheckIns = () => process.env.SENTRY_ENVIRONMENT === "production";

export function runMaintenance(
  name: MaintenanceName,
  run: () => Promise<void>,
) {
  const measured = async () => {
    try {
      await run();
    } catch (error) {
      workerMetrics.cronRuns.inc({ cron: name, outcome: "failed" });
      throw error;
    }
    workerMetrics.cronRuns.inc({ cron: name, outcome: "ok" });
    workerMetrics.cronLastSuccess.set({ cron: name }, Date.now() / 1_000);
  };
  return reportsCheckIns()
    ? withMonitor(name, measured, MONITORS[name])
    : measured();
}
