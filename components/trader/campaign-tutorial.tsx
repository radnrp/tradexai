"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlayCircleIcon } from "@hugeicons/core-free-icons";
import { quietly } from "@/lib/analytics";
import { API } from "@/lib/api/client";
import { ApiError } from "@/lib/api/session";
import { markTutorialSeen, safeVideoUrl, tutorialKey, tutorialSeen } from "@/lib/campaign-tutorial";
import { t as tr } from "@/lib/i18n";
import { qk } from "@/lib/queries";
import { haptic, openExternal } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

/** A lost answer may be sent again: the server counts each event once per account and campaign. */
const record = (event: "shown" | "clicked") =>
  void quietly(() => API.campaignTutorialEvent(event), { tries: 3, delayMs: 1_000, retryable: (e) => e instanceof ApiError && e.uncertain });

/**
 * The deposit tutorial for a new account that came from a campaign link: asked for once per session on Home (never on a tab
 * switch, never polled), and opened only when nothing else is in front (`blocked`: the welcome dialog or the tour). The server
 * decides who gets it and stops offering it after "shown"; the bot's reminder 6 hours after sign-up is the server's too.
 */
export function CampaignTutorialDialog({ userId, enabled, blocked }: { userId: string; enabled: boolean; blocked: boolean }) {
  const q = useQuery({
    queryKey: qk.campaignTutorial,
    queryFn: API.campaignTutorial,
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const tutorial = q.data?.tutorial;
  const url = safeVideoUrl(tutorial?.videoUrl);
  if (!tutorial || !url || blocked) return null;
  const key = tutorialKey(userId, tutorial.campaignCode);
  return <TutorialPopup key={key} storageKey={key} url={url} />;
}

function TutorialPopup({ storageKey, url }: { storageKey: string; url: string }) {
  // read once at mount: after a remount it's already marked and stays closed
  const [open, setOpen] = useState(() => !tutorialSeen(storageKey));
  const recorded = useRef(false);

  // after it's on screen
  useEffect(() => {
    if (!open || recorded.current) return;
    recorded.current = true;
    markTutorialSeen(storageKey);
    record("shown");
  }, [open, storageKey]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
      <DialogContent className="items-center text-center">
        <span className="hero-gradient mx-auto grid size-20 place-items-center rounded-full text-primary ring-1 ring-white/10">
          <Icon icon={PlayCircleIcon} size={40} />
        </span>
        <DialogTitle className="text-h1">{tr("Fund and activate XENO")}</DialogTitle>
        <DialogDescription>{tr("Watch the short tutorial and follow the steps to fund and activate XENO.")}</DialogDescription>
        <div className="mt-1 flex w-full flex-col gap-2">
          <Button
            size="lg"
            block
            icon={<Icon icon={PlayCircleIcon} size={18} />}
            onClick={() => {
              haptic.tap();
              // the video opens whatever happens to the count
              record("clicked");
              openExternal(url);
              setOpen(false);
            }}
          >
            {tr("Watch the deposit tutorial")}
          </Button>
          <Button variant="secondary" size="lg" block onClick={() => setOpen(false)}>
            {tr("Not now")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
