import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dirSign, getLang, setLang, t } from "./i18n/index.ts";
import { fa } from "./i18n/fa.ts";
import { tx } from "./i18n/rich.ts";

afterEach(() => setLang("en"));

test("the language starts as english", () => assert.equal(getLang(), "en"));

test("english returns the key with its values", () => {
  assert.equal(t("Language"), "Language");
  assert.equal(t("Up to {n}×", { n: 200 }), "Up to 200×");
});

test("persian returns the translation", () => {
  setLang("fa");
  assert.equal(t("Language"), "زبان");
});

test("persian isolates each value so a sign or percent can't jump sides in the sentence", () => {
  setLang("fa");
  assert.equal(t("Up to {n}×", { n: 200 }), "تا ⁨200⁩×");
});

test("dirSign follows the language", () => {
  assert.equal(dirSign(), 1);
  setLang("fa");
  assert.equal(dirSign(), -1);
});

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("every catalog entry has the same placeholders as its key", () => {
  for (const [key, value] of Object.entries(fa)) assert.deepEqual(holes(value), holes(key), key);
});

test("no translation is empty and none calls the trial a gift", () => {
  for (const [key, value] of Object.entries(fa)) {
    assert.ok(value.trim(), key);
    assert.ok(!value.includes("هدیه"), key);
  }
});

test("tx keeps an element inside the sentence", () => {
  const b = createElement("b", null, "200");
  assert.equal(renderToStaticMarkup(tx("Up to {n}×", { n: b })), "Up to <b>200</b>×");
  setLang("fa");
  assert.equal(renderToStaticMarkup(tx("Up to {n}×", { n: b })), "تا <bdi><b>200</b></bdi>×");
  assert.equal(renderToStaticMarkup(tx("Up to {n}×", { n: 200 })), "تا ⁨200⁩×");
});

test("money and risk sentences keep their full meaning in persian", () => {
  setLang("fa");
  assert.match(t("All {n} trial trades used", { n: 50 }), /^همهٔ/);
  assert.equal(fa["Didn't pass the entry checks"], "بررسی‌های ورود را پاس نکرد");
  assert.equal(fa["Paid too little"], "کمتر از مبلغ لازم پرداخت شده");
  // sending the wrong coin loses the user's money; the tokens themselves aren't what's lost
  assert.match(fa["Send only {coin}. Other tokens or networks are lost."], /پولتان از بین می‌رود/);
  assert.match(fa["Send only {coin} on {network}. Other tokens or networks are lost."], /پولتان از بین می‌رود/);
});

/** Every screen and shared component, as lib/i18n-coverage.test.ts lists them. */
const SCREENS_TSX = () => ["app", "components"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => `${d}/${f}`));

test("each section has one name: TradeXai balance and Aster", () => {
  assert.equal(fa["TradeXai balance"], "موجودی TradeXai");
  assert.equal(fa["Aster"], "Aster");
  assert.equal(fa["Aster history"], "تاریخچهٔ Aster");
  assert.ok(!("Aster exchange" in fa) && !("TradeXai account" in fa));
  const left = SCREENS_TSX().filter((f) => /"Aster exchange|"TradeXai account"/.test(readFileSync(f, "utf8")));
  assert.deepEqual(left, []);
});

test("Persian joins figures with the comma, not a middle dot the font draws as a zero", () => {
  assert.equal(fa["Closed {closed} · open {open}"], "بسته {closed}، باز {open}");
  assert.equal(fa["{n} closed trades: {wins} in profit · {losses} in loss"], "{n} ترید بسته: {wins} سود، {losses} ضرر");
});

test("the agent card's closed P&L and ROI are separate placeholders, so each isolates itself in RTL", () => {
  assert.equal(fa["Closed {closed} ({roi}) · open {open}"], "بسته {closed} ({roi})، باز {open}");
});

test("a single closed trade reads in the singular", () => {
  assert.equal(fa["{n} closed trade: {wins} in profit · {losses} in loss"], "{n} ترید بسته: {wins} سود، {losses} ضرر");
});
