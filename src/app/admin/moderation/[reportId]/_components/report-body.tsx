import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Flag, ShieldUser } from "lucide-react";
import {
  moderation,
  reportId as reportIdSchema,
  reviewReachOf,
  type ReportDetail,
} from "@/features/moderation";
import { reportedName } from "@/features/moderation/components/report-words";
import {
  formatRelativeTime,
  resolveLocale,
  wordsLocale,
  type Locale as Notation,
} from "@/lib/format";
import {
  getDictionary,
  getLocale,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { adminPersonHref } from "@/lib/profile-routes";
import { hrefWith } from "@/lib/search-params";
import {
  BackLink,
  DETAIL_TITLE,
  DetailHeader,
  DetailLayout,
  DetailMediaIcon,
  DetailMeta,
  DetailNotice,
  DetailSection,
  MetaBadge,
} from "../../../_components/detail-page";
import { SidePanel } from "../../../_components/side-panel";
import { SuspensionPanel } from "../../../_components/suspension-panel";
import { RelativeTime, TimelineBubble } from "../../../_components/timeline";
import { readActiveScope, type AdminSearchParams } from "../../../active-scope";
import { DecideReport } from "./decide-report";
import { WriteToPerson } from "./write-to-person";

export async function ReportBody({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<AdminSearchParams>;
}) {
  const [{ session, scope, scopeQuery }, { reportId }] = await Promise.all([
    readActiveScope(searchParams, "moderation"),
    params,
  ]);
  if (!reportIdSchema.safeParse(reportId).success) notFound();

  const report = await moderation.getReport(
    reportId,
    reviewReachOf(session.user.id, scope),
  );
  if (!report) notFound();

  const [dict, language, head] = await Promise.all([
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  const strings = dict.admin.moderation;
  const detail = strings.detail;
  const words = wordsLocale(language);
  const now = new Date();
  const name = reportedName(report, strings.someone);
  const { reporter } = report;
  const answerable = report.manager ?? report.reportedUser;

  return (
    <>
      <BackLink
        href={`/admin/moderation${scopeQuery}`}
        label={strings.title}
      />
      <DetailLayout
        contentFirst
        header={
          <DetailHeader
            media={
              <DetailMediaIcon
                icon={Flag}
                tone={report.status === "open" ? "mint" : "deep"}
              />
            }
            title={<span className={DETAIL_TITLE}>{name}</span>}
          >
            <DetailMeta>
              <MetaBadge>{strings.statuses[report.status]}</MetaBadge>
              <span>{strings.kinds[report.kind]}</span>
              {report.chapter ? <span>{report.chapter.name}</span> : null}
              <span>
                {formatMessage(
                  detail.reported,
                  { when: formatRelativeTime(report.createdAt, words, now) },
                  words,
                )}
              </span>
            </DetailMeta>
          </DetailHeader>
        }
        sidebar={
          <>
            <SidePanel title={detail.decision}>
              {report.status === "open" ? (
                <OpenDecision
                  report={report}
                  dict={dict}
                  language={language}
                />
              ) : (
                <div className="grid gap-2 text-2sm">
                  <p>
                    {formatMessage(
                      detail.decided[report.status],
                      {
                        name: report.decidedBy?.name ?? strings.someone,
                        when: report.decidedAt
                          ? formatRelativeTime(report.decidedAt, words, now)
                          : "",
                      },
                      words,
                    )}
                  </p>
                  {report.decisionNote ? (
                    <TimelineBubble>{report.decisionNote}</TimelineBubble>
                  ) : null}
                  <p className="text-xs text-ink-soft">{detail.retention}</p>
                </div>
              )}
            </SidePanel>
            {answerable ? (
              <SuspensionPanel
                person={answerable}
                offer
              />
            ) : null}
            <SidePanel title={detail.reporter}>
              <div className="grid gap-1 text-2sm">
                {reporter ? (
                  <PersonLink
                    href={hrefWith(
                      adminPersonHref({ kind: "user", id: reporter.id }),
                      scopeQuery,
                      {},
                    )}
                    label={reporter.name}
                  />
                ) : (
                  <span className="text-ink-soft">{strings.someone}</span>
                )}
                <p className="text-xs text-ink-soft">{detail.reporterHint}</p>
              </div>
            </SidePanel>
          </>
        }
      >
        {report.aboutAdmin ? (
          <DetailNotice icon={ShieldUser}>{detail.aboutAdmin}</DetailNotice>
        ) : null}

        <DetailSection
          title={report.kind === "message" ? detail.message : detail.person}
          bordered={false}
        >
          {report.kind === "message" ? (
            <ReportedMessage
              report={report}
              name={name}
              gone={detail.messageGone}
              notation={resolveLocale(head.get("accept-language"))}
              language={language}
              now={now}
            />
          ) : (
            <ReportedPerson
              report={report}
              label={formatMessage(detail.openProfile, { name }, words)}
              scopeQuery={scopeQuery}
              gone={strings.someone}
            />
          )}
        </DetailSection>

        <DetailSection title={detail.why}>
          <p className="text-sm font-medium">
            {dict.moderation.reasons[report.reason]}
          </p>
          {report.note ? (
            <TimelineBubble>{report.note}</TimelineBubble>
          ) : (
            <p className="text-2sm text-ink-soft">{detail.noNote}</p>
          )}
        </DetailSection>
      </DetailLayout>
    </>
  );
}

function OpenDecision({
  report,
  dict,
  language,
}: {
  report: ReportDetail;
  dict: Dictionary;
  language: Locale;
}) {
  const strings = dict.admin.moderation;
  const errors = { ...dict.common.errors, ...strings.errors };
  const { kind } = report;
  const answerable = report.manager ?? report.reportedUser;
  const name = answerable?.name ?? strings.someone;
  const removal =
    kind === "message" ? strings.removeMessage : strings.clearProfile;
  const removable =
    kind === "message"
      ? !report.messageGone
      : report.reportedUser !== null || report.reportedPassenger !== null;

  return (
    <div className="grid gap-2">
      {answerable ? (
        <WriteToPerson
          userId={answerable.id}
          label={formatMessage(strings.detail.write, { name }, language)}
          failed={strings.detail.writeFailed}
        />
      ) : null}
      {removable ? (
        <DecideReport
          reportId={report.id}
          outcome="removed"
          labels={{
            ...removal,
            body: formatMessage(removal.body, { name }, language),
            note: formatMessage(removal.note, { name }, language),
          }}
          errors={errors}
        />
      ) : null}
      <DecideReport
        reportId={report.id}
        outcome="kept"
        labels={strings.keep}
        errors={errors}
      />
    </div>
  );
}

function ReportedMessage({
  report,
  name,
  gone,
  notation,
  language,
  now,
}: {
  report: ReportDetail;
  name: string;
  gone: string;
  notation: Notation;
  language: Locale;
  now: Date;
}) {
  return (
    <div className="grid gap-2">
      <TimelineBubble>{report.messageText}</TimelineBubble>
      <p className="text-2sm text-ink-soft">
        {name}
        {report.messageSentAt ? (
          <>
            {" · "}
            <RelativeTime
              at={report.messageSentAt}
              notation={notation}
              words={language}
              now={now}
              timeZone={report.chapter?.timeZone ?? "UTC"}
            />
          </>
        ) : null}
      </p>
      {report.messageGone ? (
        <p className="text-2sm text-ink-soft">{gone}</p>
      ) : null}
    </div>
  );
}

function ReportedPerson({
  report,
  label,
  scopeQuery,
  gone,
}: {
  report: ReportDetail;
  label: string;
  scopeQuery: string;
  gone: string;
}) {
  const { reportedPassenger, reportedUser } = report;
  if (reportedPassenger)
    return (
      <PersonLink
        href={hrefWith(
          adminPersonHref({ kind: "passenger", id: reportedPassenger.id }),
          scopeQuery,
          {},
        )}
        label={label}
      />
    );
  if (reportedUser)
    return (
      <PersonLink
        href={hrefWith(
          adminPersonHref({ kind: "user", id: reportedUser.id }),
          scopeQuery,
          {},
        )}
        label={label}
      />
    );
  return <p className="text-2sm text-ink-soft">{gone}</p>;
}

function PersonLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="w-fit text-sm font-medium underline-offset-4 hover:underline"
    >
      {label}
    </Link>
  );
}
