"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { AsterStatus } from "@/lib/api/types";
import { asterAvailability } from "@/lib/aster";
import { useAsterStatus, useProMode } from "@/lib/queries";
import { tg } from "@/lib/telegram";
import { ErrorState, FlowHeader, Page, Skeleton } from "@/components/ui/primitives";
import { AsterPreviewBar } from "./aster-preview-bar";

/**
 * Every Aster screen sits in this: it reads GET /aster/status (polled; every 3 s while a connection is being approved) and hands it
 * to the screen. While PRO is off at the server (pro.enabled, or a 404) nothing of it shows: the page goes Home, like a link from
 * an old message would.
 */
export function AsterGate({
  title,
  action,
  children,
}: {
  /** Or worked out from the status, once it's read. */
  title: string | ((s: AsterStatus) => string);
  action?: React.ReactNode;
  children: (s: AsterStatus) => React.ReactNode;
}) {
  const router = useRouter();
  const q = useAsterStatus({ poll: true });
  // GET /trader's pro.enabled first (guide §1): while PRO is off, /aster/* isn't called at all
  const mode = useProMode();
  const availability = mode === "off" ? "off" : mode == null ? "unknown" : asterAvailability(q);
  useEffect(() => {
    if (availability === "off") router.replace("/");
  }, [availability, router]);

  const heading = typeof title === "function" ? (q.data ? title(q.data) : null) : title;
  // a page that chose no title (Buy a plan): no empty header row, and its first section starts near the top. Telegram's own Back
  // stays; an old client without one keeps the header for its back arrow.
  const bare = heading === "" && !action && !!tg()?.isVersionAtLeast?.("6.1");

  return (
    <Page nav={false}>
      {bare ? <div className="h-2" /> : <FlowHeader title={heading ?? ""} action={q.data ? action : undefined} />}
      {/* next dev with NEXT_PUBLIC_ASTER_PREVIEW=1 only: says the data is fake and picks a scenario */}
      <AsterPreviewBar />
      {q.data ? (
        bare ? <div className="[&>:first-child]:mt-2">{children(q.data)}</div> : children(q.data)
      ) : q.isPending || availability === "off" ? (
        <div className="mt-2 flex flex-col gap-3" aria-busy>
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-24 rounded-lg" />
        </div>
      ) : (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      )}
    </Page>
  );
}

/** Replaces the page with `href` (old links and finished flows land on the exchange tab). */
export function GoTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [router, href]);
  return null;
}
