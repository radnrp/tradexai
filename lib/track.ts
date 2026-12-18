import { useEffect, useRef } from "react";
import { onceSeen, uuid4 } from "./analytics";
import { API } from "./api/client";
import type { PageEvent } from "./api/types";
import { tg } from "./telegram";

/** Sends a page event and forgets it: one try, no retry, and a failure is dropped, so it never shows in the app. */
export function trackPage(event: PageEvent) {
  void API.pageEvent({ event, eventId: uuid4() }).catch(() => {});
}

/** The app in front of the user: the page is visible and Telegram hasn't minimized the mini app. */
const onScreen = {
  visible: () => !document.hidden && tg()?.isActive !== false,
  watch(changed: () => void) {
    const app = tg();
    document.addEventListener("visibilitychange", changed);
    app?.onEvent?.("activated", changed);
    return () => {
      document.removeEventListener("visibilitychange", changed);
      app?.offEvent?.("activated", changed);
    };
  },
};

/** Counts a page view once per visit to the page, when `shown` (its content is up, not a skeleton) and the app is on screen. */
export function useTrackView(event: PageEvent, shown: boolean) {
  const sent = useRef(false);
  useEffect(() => {
    if (!shown || sent.current) return;
    return onceSeen(onScreen, () => {
      sent.current = true;
      trackPage(event);
    });
  }, [event, shown]);
}
