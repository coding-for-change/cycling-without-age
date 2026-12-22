"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { CopyIconButton } from "@/components/copy-button";
import type { Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DetailSection } from "../../../_components/detail-page";
import { Segmented } from "../../../_components/segmented";
import { codeFont } from "./code-font";
import { EmbedHelp } from "./embed-help";
import { highlightedLines, type CodeToken } from "./embed-code";

const TOKEN_TONE: Record<CodeToken["kind"], string> = {
  tag: "font-medium text-ink",
  name: "text-ink-soft",
  value: "text-mint-ink",
  plain: "text-ink-soft",
};

const REVEAL =
  "opacity-0 group-focus-within/copy:opacity-100 group-hover/copy:opacity-100 pointer-coarse:opacity-100";

function Code({ code, label }: { code: string; label: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className={cn(
        codeFont.className,
        "p-4 pr-14 text-xs leading-5 break-all whitespace-pre-wrap outline-none [font-variant-ligatures:none] focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset",
      )}
    >
      <code>
        {highlightedLines(code).map((line, row) => (
          <span key={row}>
            {row > 0 ? "\n" : null}
            {line.map((token, index) => (
              <span
                key={index}
                className={TOKEN_TONE[token.kind]}
              >
                {token.text}
              </span>
            ))}
          </span>
        ))}
      </code>
    </pre>
  );
}

export function EmbedSnippet({
  code,
  pageUrl,
  labels,
}: {
  code: { auto: string; fixed: string };
  pageUrl: string;
  labels: Dictionary["admin"]["embeds"]["detail"]["code"];
}) {
  const [kind, setKind] = useState<keyof typeof code>("auto");

  return (
    <>
      <DetailSection
        title={
          <span className="flex items-center gap-1">
            {labels.title}
            <EmbedHelp labels={labels.help} />
          </span>
        }
        description={labels.body}
      >
        <div className="overflow-hidden rounded-xl border border-line">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.25 border-b border-line p-2">
            <Segmented
              value={kind}
              onChange={setKind}
              label={labels.kind}
              options={[
                { value: "auto", label: labels.auto },
                { value: "fixed", label: labels.fixed },
              ]}
            />
            <p className="min-w-0 flex-1 basis-64 px-1 text-xs text-ink-soft">
              {kind === "auto" ? labels.autoHint : labels.fixedHint}
            </p>
          </div>
          <div className="group/copy relative bg-canvas-deep">
            <Code
              code={code[kind]}
              label={labels.title}
            />
            <CopyIconButton
              key={kind}
              value={code[kind]}
              label={labels.copy}
              copiedLabel={labels.copied}
              className={cn("absolute right-2 bottom-2", REVEAL)}
            />
          </div>
        </div>
      </DetailSection>

      <DetailSection
        title={labels.page}
        description={labels.pageBody}
      >
        <div className="group/copy flex min-h-12 items-center gap-2 rounded-xl border border-line bg-canvas-deep py-1 pr-2 pl-4">
          <a
            href={pageUrl}
            target="_blank"
            rel="noopener"
            title={labels.open}
            className="flex min-h-9 min-w-0 flex-1 items-center gap-1.25 rounded-md outline-none hover:underline hover:underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className={cn(codeFont.className, "truncate text-xs")}>
              {pageUrl}
            </span>
            <ArrowUpRight
              aria-hidden
              className="size-3.5 shrink-0 text-ink-soft"
            />
            <span className="sr-only">{labels.open}</span>
          </a>
          <CopyIconButton
            value={pageUrl}
            label={labels.copyLink}
            copiedLabel={labels.copied}
            className={REVEAL}
          />
        </div>
      </DetailSection>
    </>
  );
}
