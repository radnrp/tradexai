import assert from "node:assert/strict";
import { test } from "node:test";
import { markTutorialSeen, safeVideoUrl, tutorialKey, tutorialSeen } from "./campaign-tutorial.ts";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("only a plain https link is opened", () => {
  assert.equal(safeVideoUrl("https://example.com/deposit-tutorial"), "https://example.com/deposit-tutorial");
  assert.equal(safeVideoUrl("http://example.com/v"), null);
  assert.equal(safeVideoUrl("javascript:alert(1)"), null);
  assert.equal(safeVideoUrl("https://u:p@example.com/v"), null);
  assert.equal(safeVideoUrl("not a url"), null);
  assert.equal(safeVideoUrl(null), null);
});

test("the key names the user and the campaign", () => {
  assert.equal(tutorialKey("u1", "EXAMPLE"), "campaign-tutorial:u1:EXAMPLE");
});

test("seen once marked, per user and campaign", () => {
  const s = mem();
  assert.equal(tutorialSeen("campaign-tutorial:a:X", s), false);
  assert.equal(tutorialSeen("campaign-tutorial:a:X", s), false); // reading doesn't mark
  markTutorialSeen("campaign-tutorial:a:X", s);
  assert.equal(tutorialSeen("campaign-tutorial:a:X", s), true);
  assert.equal(tutorialSeen("campaign-tutorial:a:Y", s), false);
});

test("one already in storage (a reload of the same open) counts as seen", () => {
  const s = mem();
  s.setItem("campaign-tutorial:b:X", "1");
  assert.equal(tutorialSeen("campaign-tutorial:b:X", s), true);
});

test("storage that throws still remembers it in memory", () => {
  const broken = {
    getItem: (): string | null => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(tutorialSeen("campaign-tutorial:c:X", broken), false);
  markTutorialSeen("campaign-tutorial:c:X", broken);
  assert.equal(tutorialSeen("campaign-tutorial:c:X", broken), true);
});
