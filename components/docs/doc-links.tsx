"use client";
import { Fragment } from "react";
import Link from "next/link";
import { LISTED_DOCS } from "@/lib/docs";
import { t } from "@/lib/i18n";

/** The documents as a quiet line at the very end of a screen: How it works · Rules · Terms of use. */
export function DocLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label={t("More to read")} className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-caption text-muted-foreground ${className}`}>
      {LISTED_DOCS.map((d, i) => (
        <Fragment key={d.id}>
          {i > 0 && <span aria-hidden>·</span>}
          <Link href={d.path} className="hit-area underline-offset-4 active:text-foreground hover:underline">
            {t(d.label)}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
