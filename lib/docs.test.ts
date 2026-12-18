import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AGENT_INFO_FILE, DOCS, docBotLink, docFile, docPath, langFile, LISTED_DOCS, parseDoc, parseInline } from "./docs.ts";

test("bold and links; other documents become app paths, https stays external, anything else is text", () => {
  assert.deepEqual(parseInline("a **b** [c](rules.md) [d](https://t.me/x) [e](javascript:x)"), [
    { kind: "text", text: "a " },
    { kind: "bold", text: "b" },
    { kind: "text", text: " " },
    { kind: "link", text: "c", to: "/rules" },
    { kind: "text", text: " " },
    { kind: "link", text: "d", href: "https://t.me/x" },
    { kind: "text", text: " " },
    { kind: "text", text: "e" },
  ]);
  assert.deepEqual(parseInline("[t](terms-of-use.md)"), [{ kind: "link", text: "t", to: "/terms" }]);
});

test("title, lead, sections, lists with Persian numbers, tables", () => {
  const d = parseDoc("# T\n\nlead one\nstill lead\n\n## S1\n\n- a\n- b\n\n۱. x  \n۲. y\n\n| h1 | h2 |\n|---|---|\n| c | d |\n\n## S2\n\nend");
  assert.equal(d.title, "T");
  assert.deepEqual(d.lead, [{ kind: "p", content: [{ kind: "text", text: "lead one still lead" }] }]);
  assert.deepEqual(
    d.sections.map((s) => [s.heading, s.blocks.map((b) => b.kind)]),
    [
      ["S1", ["ul", "ol", "table"]],
      ["S2", ["p"]],
    ],
  );
  const [ul, ol, table] = d.sections[0].blocks;
  assert.equal(ul.kind === "ul" && ul.items.length, 2);
  assert.deepEqual(ol.kind === "ol" && ol.items[1], [{ kind: "text", text: "y" }]);
  assert.deepEqual(table.kind === "table" && [table.head.length, table.rows.length, table.rows[0][1]], [2, 1, [{ kind: "text", text: "d" }]]);
});

test("every document parses in both languages, with the same sections and links", () => {
  for (const d of [...DOCS.map((x) => ({ id: x.id, file: x.file })), { id: "agent-info", file: AGENT_INFO_FILE }]) {
    const [fa, en] = (["fa", "en"] as const).map((l) => parseDoc(readFileSync(`content/docs/${langFile(d.file, l)}`, "utf8")));
    for (const [l, doc] of [["fa", fa], ["en", en]] as const) {
      assert.ok(doc.title, `${d.id} ${l}`);
      assert.ok(doc.sections.length >= 3, `${d.id} ${l}`);
      assert.ok(!/\]\(|\*\*/.test(JSON.stringify(doc)), `${d.id} ${l}: unparsed markdown left`);
    }
    // a translation that drops a section, a list item, a table row or a link shows up here
    const shape = (doc: typeof fa) => JSON.stringify([doc.lead, ...doc.sections.map((s) => s.blocks)], (k, v) => (k === "text" ? undefined : v));
    assert.equal(shape(en), shape(fa), d.id);
  }
});

test("start params open their document only", () => {
  assert.equal(docPath("doc_rules"), "/rules");
  assert.equal(docPath("doc_terms"), "/terms");
  assert.equal(docPath("doc_how"), "/how-it-works");
  assert.equal(docPath("doc_partners"), "/partners");
  for (const s of [undefined, null, "", "cmp_launch", "ntf_" + "a".repeat(32) + "_home", "0123456789abcdef", "doc_x"]) assert.equal(docPath(s), null);
  assert.equal(docBotLink("rules", "Bot", "App"), "https://t.me/Bot/App?startapp=doc_rules");
  assert.equal(docBotLink("terms", "Bot", ""), "https://t.me/Bot?startapp=doc_terms");
  assert.equal(docBotLink("terms", "", "App"), null);
  assert.equal(docFile("terms", "fa"), "terms-of-use.md");
  assert.equal(docFile("terms", "en"), "terms-of-use.en.md");
  assert.equal(langFile(AGENT_INFO_FILE, "en"), "agent-info.en.md");
});

test("the partner rules stay out of the app's lists, and the owner's internal note out of the text", () => {
  assert.deepEqual(LISTED_DOCS.map((d) => d.id), ["how-it-works", "rules", "terms"]);
  for (const l of ["fa", "en"] as const) assert.doesNotMatch(readFileSync(`content/docs/${docFile("partners", l)}`, "utf8"), /یادداشت|داخلی برای مالک|Draft|پیشنهادی|Phase3|internal/i);
});
