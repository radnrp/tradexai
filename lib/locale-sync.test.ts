import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocaleSync, type Locale } from "./locale-sync.ts";

class Transient extends Error {}
const retryable = (e: unknown) => e instanceof Transient;

/** A fake PATCH that records calls and answers when told to. */
function server() {
  const calls: Locale[] = [];
  const pending: { resolve: () => void; reject: (e: unknown) => void }[] = [];
  const send = (l: Locale) => {
    calls.push(l);
    return new Promise<{ locale: Locale }>((resolve, reject) => pending.push({ resolve: () => resolve({ locale: l }), reject }));
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return {
    calls,
    send,
    answer: async () => (await tick(), pending.shift()!.resolve(), await tick()),
    fail: async (e: unknown) => (await tick(), pending.shift()!.reject(e), await tick()),
    tick,
  };
}

test("nothing is sent before a session, nor when the server already has the language", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable });
  sync.want("fa");
  assert.equal(sync.wanted(), "fa");
  assert.deepEqual(s.calls, []);
  sync.start("fa", s.send);
  await s.tick();
  assert.deepEqual(s.calls, []);
});

test("a restored session with another saved language sends one PATCH", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable });
  sync.want("fa");
  sync.start("en", s.send);
  await s.answer();
  await sync.settled();
  assert.deepEqual(s.calls, ["fa"]);
});

test("an empty saved language counts as different", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable });
  sync.start(null, s.send);
  sync.want("en");
  await s.answer();
  assert.deepEqual(s.calls, ["en"]);
});

test("quick changes go one at a time and the last one wins", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable });
  sync.start("en", s.send);
  sync.want("fa");
  sync.want("en");
  sync.want("fa");
  await s.tick();
  assert.deepEqual(s.calls, ["fa"]); // one request for the three taps
  await s.answer(); // server now has fa, the app wants fa: done
  await sync.settled();
  assert.deepEqual(s.calls, ["fa"]);

  sync.want("en");
  sync.want("fa");
  await s.answer(); // en confirmed, fa still wanted
  await s.answer();
  await sync.settled();
  assert.deepEqual(s.calls, ["fa", "en", "fa"]);
});

test("a passing failure is retried later; a refused value isn't", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable, retryMs: 1 });
  sync.start("en", s.send);
  sync.want("fa");
  await s.fail(new Transient());
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(s.calls, ["fa", "fa"]);
  await s.fail(new Error("400"));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(s.calls, ["fa", "fa"]);
  // choosing it again is a new change: sent once more (en needs nothing, the server still has it)
  sync.want("en");
  sync.want("fa");
  await s.answer();
  await sync.settled();
  assert.deepEqual(s.calls, ["fa", "fa", "fa"]);
});

test("after the session ends nothing more is sent", async () => {
  const s = server();
  const sync = createLocaleSync({ retryable, retryMs: 1 });
  sync.start("en", s.send);
  sync.want("fa");
  await s.fail(new Transient());
  sync.stop();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(s.calls, ["fa"]);
});
