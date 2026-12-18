"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { docPath } from "@/lib/docs";
import { tg } from "@/lib/telegram";

// One app open lands its link once: a WebView reload keeps the same auth_date and start param, so it isn't replayed.
const HANDLED = "txai.doclink";

/** The bot's commission messages (guide 2026-12-18): startapp=referrals opens Invite friends. */
const INVITE = "referrals";

/**
 * A bot button that opens a page (t.me/<bot>/<app>?startapp=doc_rules, or `referrals`) lands on it after sign-in. It replaces the
 * first page, so Back goes Home. Nothing for the server to check: the documents are public, and Invite friends is the user's own.
 */
export function DocLink() {
  const router = useRouter();
  useEffect(() => {
    const app = tg();
    const start = app?.initDataUnsafe.start_param;
    const path = start === INVITE ? "/referrals" : docPath(start);
    if (!app || !path) return;
    const key = `${app.initDataUnsafe.auth_date ?? ""}:${start}`;
    try {
      if (sessionStorage.getItem(HANDLED) === key) return;
      sessionStorage.setItem(HANDLED, key);
    } catch {}
    if (location.pathname !== path) router.replace(path);
  }, [router]);
  return null;
}
