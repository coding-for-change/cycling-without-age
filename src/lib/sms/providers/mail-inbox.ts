import { sendMail } from "@/lib/mailer";
import type { SmsProvider } from "../types";

export const SMS_INBOX_DOMAIN = "sms.cwa.local";

export const mailInbox: SmsProvider = async (msisdn, message) => {
  await sendMail({
    to: `${msisdn}@${SMS_INBOX_DOMAIN}`,
    subject: `SMS +${msisdn}`,
    text: message,
  });
};
