"use client";
import { useState } from "react";
import { Share08Icon } from "@hugeicons/core-free-icons";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";
import { ShareSheet, type ShareSubject } from "./share-sheet";

/**
 * A round share button and its sheet. `subject` is read when tapped, so a trade is shared as it was at that moment and a poll
 * doesn't redraw the picture under the user. The tap never reaches a parent's own click (a position card opens its chart).
 */
export function ShareButton({ subject }: { subject: () => ShareSubject }) {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState<ShareSubject | null>(null);
  return (
    <>
      <button
        type="button"
        aria-label={t("Share result")}
        onClick={(e) => {
          e.stopPropagation();
          haptic.tap();
          setSnap(subject());
          setOpen(true);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className="hit-area grid size-9 shrink-0 place-items-center rounded-full bg-surface-raised text-primary transition-transform duration-100 active:scale-95"
      >
        <Icon icon={Share08Icon} size={18} />
      </button>
      {/* outside the card's click area in the tree too: the sheet is portalled, but React events still bubble through it */}
      <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="contents">
        <ShareSheet subject={snap} open={open} onClose={() => setOpen(false)} />
      </span>
    </>
  );
}
