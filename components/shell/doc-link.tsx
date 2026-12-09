"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { docPath } from "@/lib/docs";
import { tg } from "@/lib/telegram";

// One app open lands its link once: a WebView reload keeps the same auth_date and start param, so it isn't replayed.
const HANDLED = "txai.doclink";

/**
 * A bot button that opens a document (t.me/<bot>/<app>?startapp=doc_rules) lands on that page after sign-in. It replaces the
 * first page, so Back goes Home. Nothing for the server to check: the documents are public.
 */
export function DocLink() {
  const router = useRouter();
  useEffect(() => {
    const app = tg();
    const path = docPath(app?.initDataUnsafe.start_param);
    if (!app || !path) return;
    const key = `${app.initDataUnsafe.auth_date ?? ""}:${app.initDataUnsafe.start_param}`;
    try {
      if (sessionStorage.getItem(HANDLED) === key) return;
      sessionStorage.setItem(HANDLED, key);
    } catch {}
    if (location.pathname !== path) router.replace(path);
  }, [router]);
  return null;
}
