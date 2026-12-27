import { profile } from "@/features/profile";
import { requireAdminScope } from "@/lib/auth-guards";
import { getDictionary } from "@/lib/i18n";
import { ReportAlertsMenu } from "./report-alerts-menu";

export async function ReportAlerts() {
  const [{ session }, dict] = await Promise.all([
    requireAdminScope(),
    getDictionary(),
  ]);
  const account = await profile.getProfile(session.user.id);
  if (!account) return null;

  const { field, notifications } = dict.account;
  return (
    <ReportAlertsMenu
      push={account.notifyReportPush}
      email={account.notifyReportEmail}
      strings={dict.admin.moderation.alerts}
      labels={{
        ...field,
        errors: {
          ...field.errors,
          permissionDenied: notifications.permissionDenied,
        },
      }}
    />
  );
}
