"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PRO_HOME } from "@/lib/pro";
import { useAsterStatus, useProMode } from "@/lib/queries";
import { tg } from "@/lib/telegram";
import { useTrackView } from "@/lib/track";
import { AsterExchange } from "@/components/aster/aster-exchange";
import { ProBackdrop } from "@/components/pro/pro-showcase";
import { FlowHeader, Page, Skeleton } from "@/components/ui/primitives";

/**
 * The upgrade page (guide §1): what PRO is, its risk level, the setup steps and the plans, for a user still in the normal view.
 * Once PRO runs, its home is the Agent tab, so this page moves there; while PRO is off at the server it goes Home.
 */
export default function ProPage() {
  const router = useRouter();
  const mode = useProMode();
  const nativeBack = !!tg()?.isVersionAtLeast?.("6.1");
  useEffect(() => {
    if (mode === "pro") router.replace(PRO_HOME);
    else if (mode === "off") router.replace("/");
  }, [mode, router]);
  // counted once the page itself is up (AsterExchange's own read), not its skeleton or the way through to PRO's home
  const ready = !!useAsterStatus().data;
  useTrackView("pro_page_viewed", mode === "normal" && ready);

  return (
    <>
      {/* the whole page in PRO's dark gold, behind the page (outside its moving main, so it stays fixed) */}
      <ProBackdrop />
      {/* above the backdrop: the body's own background would otherwise cover it */}
      <div className="relative z-[1]">
        <Page nav={false}>
          {/* no title row: the card's own PRO mark names the page; Telegram's Back stays, an old client keeps a header for its arrow */}
          {nativeBack ? <div className="h-3" /> : <FlowHeader title="" />}
          {mode === "normal" ? (
            <AsterExchange />
          ) : (
            <div className="mt-2 flex flex-col gap-3" aria-busy>
              <Skeleton className="h-40 rounded-xl" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
          )}
        </Page>
      </div>
    </>
  );
}
