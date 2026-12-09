"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { API } from "@/lib/api/client";
import { takeLanding } from "@/lib/api/session";
import { isProStartParam, proLanding, proMode } from "@/lib/pro";
import { qk } from "@/lib/queries";
import { tg } from "@/lib/telegram";

// One app open lands its link once: a WebView reload keeps the same auth_date and start param, so it isn't replayed.
const HANDLED = "txai.prolink";

/**
 * A link to PRO (guide §6): the sign-in's `landing: "pro"`, or a PRO start param (`pro`, `aster`, `cmp_<code>_pro`,
 * `ntf_<token>_pro`). After sign-in it opens the PRO page once PRO runs, otherwise the upgrade page, replacing the first page so
 * Back goes Home. While PRO is off at the server the app simply stays where it opened.
 */
export function ProLink() {
  const router = useRouter();
  const qc = useQueryClient();
  useEffect(() => {
    const app = tg();
    const start = app?.initDataUnsafe.start_param;
    const fromLogin = takeLanding() === "pro";
    if (!app || (!fromLogin && !isProStartParam(start))) return;
    const key = `${app.initDataUnsafe.auth_date ?? ""}:${start ?? ""}`;
    try {
      if (sessionStorage.getItem(HANDLED) === key) return;
      sessionStorage.setItem(HANDLED, key);
    } catch {}
    const from = location.pathname;
    void qc
      .fetchQuery({ queryKey: qk.trader, queryFn: API.trader })
      .then((t) => {
        const to = proLanding(proMode(t));
        // once the user has moved on, nothing moves them
        if (to && location.pathname === from && from !== to) router.replace(to);
      })
      .catch(() => {});
  }, [router, qc]);
  return null;
}
