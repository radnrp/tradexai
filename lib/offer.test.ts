import { test } from "node:test";
import assert from "node:assert/strict";
import { clockOffset, countdownParts, localDay, offerLive, offerRemaining, planDiscount, popupKey } from "./offer.ts";

test("the countdown runs on the server's clock, not the phone's", () => {
  // the phone is 2 minutes behind the server
  const received = Date.parse("2026-12-10T08:13:02.000Z");
  const offset = clockOffset("2026-12-10T08:15:02.000Z", received);
  assert.equal(offset, 120_000);
  assert.equal(offerRemaining("2026-12-10T08:16:02.000Z", offset, received), 60_000);
  // unreadable server time: no correction; unreadable end: nothing left
  assert.equal(clockOffset(undefined, received), 0);
  assert.equal(clockOffset("x", received), 0);
  assert.equal(offerRemaining("x", 0, received), 0);
  // past the end: zero, never negative
  assert.equal(offerRemaining("2026-12-10T08:00:00.000Z", 0, received), 0);
});

test("days, then HH:MM:SS", () => {
  assert.deepEqual(countdownParts(((13 * 24 + 12) * 3600 + 14 * 60 + 58) * 1000), { days: 13, clock: "12:14:58" });
  assert.deepEqual(countdownParts((5 * 3600 + 7) * 1000 + 999), { days: 0, clock: "05:00:07" });
  assert.deepEqual(countdownParts(-5), { days: 0, clock: "00:00:00" });
});

test("the pop-up key is per offer and per local day", () => {
  const d = new Date(2026, 11, 10, 23, 59);
  assert.equal(localDay(d), "2026-12-10");
  assert.equal(popupKey("abc", d), "pro-offer-popup:abc:2026-12-10");
  assert.equal(popupKey("abc", new Date(2026, 11, 11, 0, 1)), "pro-offer-popup:abc:2026-12-11");
});

test("a plan shows a discount only when the server gives one", () => {
  assert.deepEqual(planDiscount({ price: "70.00000000", listPrice: "100.00000000", discountPercent: 30 }), { percent: 30, listPrice: "100.00000000" });
  assert.equal(planDiscount({ price: "100.00000000", listPrice: "100.00000000", discountPercent: null }), null);
  assert.equal(planDiscount({ price: "100.00000000" }), null);
  assert.equal(planDiscount({ price: "100.00000000", listPrice: "100.00000000", discountPercent: 0 }), null);
});

test("an offer is live until its end on the server's clock", () => {
  const offer = { id: "o", startsAt: "2026-12-09T00:00:00.000Z", endsAt: "2026-12-10T00:00:00.000Z", discounts: { "aster-3m": 30 }, maxDiscountPercent: 30 };
  assert.equal(offerLive(offer, 0, Date.parse("2026-12-09T23:59:59.000Z")), true);
  assert.equal(offerLive(offer, 0, Date.parse("2026-12-10T00:00:00.000Z")), false);
  assert.equal(offerLive(null, 0, 0), false);
});
