"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { t as tr } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { copyText } from "@/components/ui/controls";
import { Icon } from "@/components/ui/icon";

/** The link as a tear-off ticket: tap anywhere on it to copy. The code part is what makes it yours, so it stands out. */
export function InviteTicket({ link, code }: { link: string | null; code: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const text = link ?? code;
  const tail = encodeURIComponent(code);
  // the link's start, shown small above the code; a link that doesn't end in the code is shown whole
  const base = link?.endsWith(tail) ? link.replace("https://", "").slice(0, -tail.length) : null;

  return (
    <button
      type="button"
      onClick={() =>
        copyText(text).then(() => {
          haptic.success();
          setCopied(true);
        })
      }
      aria-label={tr(copied ? "Copied" : link ? "Copy invite link" : "Copy invite code")}
      className={`mt-3 flex w-full items-center gap-3 rounded-md border border-dashed p-3 text-start transition-colors ${copied ? "border-primary bg-primary/6" : "border-subtle bg-surface-raised active:bg-surface"}`}
    >
      <span className="min-w-0 flex-1">
        {base != null && <span dir="ltr" className="block truncate font-latin text-caption text-muted-foreground">{base}</span>}
        <span dir="ltr" className={`block truncate font-latin tracking-wide ${link && base == null ? "text-body-sm" : "text-h2"}`}>{link && base == null ? link : code}</span>
      </span>
      <span className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-label ${copied ? "bg-primary text-primary-foreground" : "bg-surface text-foreground"}`}>
        <motion.span key={String(copied)} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} className="flex">
          <Icon icon={copied ? Tick02Icon : Copy01Icon} size={16} />
        </motion.span>
        {tr(copied ? "Copied" : "Copy")}
      </span>
    </button>
  );
}
