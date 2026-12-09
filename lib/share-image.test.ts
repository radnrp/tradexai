// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageInfo, safeTelegramLink, shareFormatOf } from "./share-image.ts";

const png = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

// SOI, an APP0 segment of 16 bytes, then a baseline frame header
const jpeg = (w: number, h: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0), 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 0, 0, 0, 0]);

test("reads a PNG's and a JPEG's size from their headers", () => {
  assert.deepEqual(imageInfo(png(1080, 1350)), { type: "png", width: 1080, height: 1350 });
  assert.deepEqual(imageInfo(jpeg(1080, 1920)), { type: "jpeg", width: 1080, height: 1920 });
});

test("anything else isn't an image", () => {
  assert.equal(imageInfo(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);
  assert.equal(imageInfo(new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  const bad = png(1, 1);
  bad[12] = 0x41;
  assert.equal(imageInfo(bad), null);
});

test("only the two share sizes are accepted", () => {
  assert.equal(shareFormatOf({ width: 1080, height: 1350 }), "post");
  assert.equal(shareFormatOf({ width: 1080, height: 1920 }), "story");
  assert.equal(shareFormatOf({ width: 4000, height: 4000 }), null);
});

test("the shared page only links on to Telegram", () => {
  assert.equal(safeTelegramLink("https://t.me/TRADExAIAppbot/TradeXAI?startapp=ABC"), "https://t.me/TRADExAIAppbot/TradeXAI?startapp=ABC");
  assert.equal(safeTelegramLink("https://evil.example/t.me"), null);
  assert.equal(safeTelegramLink("javascript:alert(1)"), null);
  assert.equal(safeTelegramLink("https://user@t.me/x"), null);
  assert.equal(safeTelegramLink(null), null);
});
