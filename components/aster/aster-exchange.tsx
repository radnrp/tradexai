"use client";
import { asterView } from "@/lib/aster";
import { useAsterStatus } from "@/lib/queries";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { AsterDashboard } from "./aster-dashboard";
import { AsterHub } from "./aster-hub";
import { AsterPreviewBar } from "./aster-preview-bar";

/**
 * The exchange side of the Agent tab. Polls GET /aster/status (every 3 s while Aster confirms a connection): the hub with its steps
 * until a connection works, the dashboard after. The Agent tab shows this switch only while the mode is on.
 */
export function AsterExchange() {
  const q = useAsterStatus({ poll: true });
  const s = q.data;
  return (
    <>
      {/* next dev with NEXT_PUBLIC_ASTER_PREVIEW=1 only */}
      <AsterPreviewBar />
      {s ? (
        (() => {
          const v = asterView(s);
          return v.stage === "dashboard" ? <AsterDashboard s={s} lost={v.lost} lastError={v.lastError} /> : <AsterHub s={s} />;
        })()
      ) : q.isPending ? (
        <div className="flex flex-col gap-3" aria-busy>
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-40 rounded-lg" />
          <Skeleton className="h-56 rounded-lg" />
        </div>
      ) : (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      )}
    </>
  );
}
