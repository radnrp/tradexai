// The app's documents (How it works & FAQ, rules, terms of use): Markdown in content/docs, read at build time and drawn as in-app pages.
// A bot button opens one directly: t.me/<bot>/<app>?startapp=doc_<id>.
import type { Key, Lang } from "./i18n/index.ts";

export type DocId = "rules" | "terms" | "how-it-works" | "partners";
export type DocPath = `/${DocId}`;

type DocMeta = { id: DocId; path: DocPath; file: string; label: Key; startParam: string; unlisted?: true };

/**
 * Footer and Profile order. `file` is the Persian text under content/docs, and the name the documents link each other by; the
 * English text sits beside it as `<name>.en.md`. `unlisted` keeps a document out of those lists: the partner rules open from the PRO
 * commission card, which shows them only while the program is on at the server.
 */
export const DOCS: DocMeta[] = [
  { id: "how-it-works", path: "/how-it-works", file: "how-it-works.md", label: "How it works & FAQ", startParam: "doc_how" },
  { id: "rules", path: "/rules", file: "rules.md", label: "Rules", startParam: "doc_rules" },
  { id: "terms", path: "/terms", file: "terms-of-use.md", label: "Terms of use", startParam: "doc_terms" },
  { id: "partners", path: "/partners", file: "partners.md", label: "Partner program rules", startParam: "doc_partners", unlisted: true },
];
/** What the footer, Profile and "More to read" list. */
export const LISTED_DOCS = DOCS.filter((d) => !d.unlisted);

export const docMeta = (id: DocId) => DOCS.find((d) => d.id === id)!;

/** A text in one language: "rules.md" in Persian, "rules.en.md" in English. */
export const langFile = (file: string, lang: Lang) => (lang === "fa" ? file : file.replace(/\.md$/, ".en.md"));
/** The file holding a document in one language. */
export const docFile = (id: DocId, lang: Lang) => langFile(docMeta(id).file, lang);

/** Agent info: written like the documents, but opened from the Agent tab only, so it isn't in DOCS (footer, Profile, bot links). */
export const AGENT_INFO_FILE = "agent-info.md";

/** The page a start param opens ("doc_rules" → "/rules"); null for anything else (a referral code, a campaign, a notification). */
export const docPath = (startParam: string | null | undefined): DocPath | null => DOCS.find((d) => d.startParam === startParam)?.path ?? null;

/** The link a bot button uses; null without the bot's username. */
export function docBotLink(id: DocId, bot: string, app: string): string | null {
  if (!bot) return null;
  return `https://t.me/${bot}${app ? `/${app}` : ""}?startapp=${docMeta(id).startParam}`;
}

/** Bold text, or a link: `to` is an app path for another document, `href` an https URL; any other target stays plain text. */
export type Inline = { kind: "text"; text: string } | { kind: "bold"; text: string } | { kind: "link"; text: string; to?: DocPath; href?: string };
export type Block =
  | { kind: "p"; content: Inline[] }
  | { kind: "h3"; content: Inline[] }
  | { kind: "ul"; items: Inline[][] }
  | { kind: "ol"; items: Inline[][] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };
export type Doc = { title: string; lead: Block[]; sections: { heading: string; blocks: Block[] }[] };
/** A document in both of the app's languages; the page shows the one the app is in. */
export type DocSet = Record<Lang, Doc>;

function target(url: string): { to?: DocPath; href?: string } {
  const doc = DOCS.find((d) => d.file === url.replace(/^\.\//, "").replace(/#.*$/, ""));
  if (doc) return { to: doc.path };
  if (/^https:\/\/[^\s]+$/.test(url)) return { href: url };
  return {};
}

/** `**bold**` and `[text](url)`; everything else is text as written. */
export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let at = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > at) out.push({ kind: "text", text: s.slice(at, m.index) });
    if (m[1] != null) out.push({ kind: "bold", text: m[1] });
    else {
      const t = target(m[3]);
      out.push(t.to || t.href ? { kind: "link", text: m[2], ...t } : { kind: "text", text: m[2] });
    }
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ kind: "text", text: s.slice(at) });
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => parseInline(c.trim()));
const isRule = (line: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());
const UL = /^[-*]\s+(.*)$/;
// Persian or Latin digits: "۱. …" as well as "1. …"
const OL = /^[0-9۰-۹]+[.)]\s+(.*)$/;

/**
 * The small Markdown the documents use: one `#` title, `##` sections (`###` subheadings), paragraphs, `-` and numbered lists,
 * tables, bold and links. What comes before the first section is the lead.
 */
export function parseDoc(md: string): Doc {
  const doc: Doc = { title: "", lead: [], sections: [] };
  let blocks = doc.lead;
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", content: parseInline(para.join(" ")) });
    para = [];
  };
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      flush();
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^#\s+(.*)$/))) {
      flush();
      doc.title = m[1];
    } else if ((m = line.match(/^##\s+(.*)$/))) {
      flush();
      const section = { heading: m[1], blocks: [] as Block[] };
      doc.sections.push(section);
      blocks = section.blocks;
    } else if ((m = line.match(/^#{3,}\s+(.*)$/))) {
      flush();
      blocks.push({ kind: "h3", content: parseInline(m[1]) });
    } else if (line.startsWith("|")) {
      flush();
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++].trim());
      i--;
      const body = rows.filter((r, n) => !(n === 1 && isRule(r)));
      const hasHead = rows.length > 1 && isRule(rows[1]);
      blocks.push({ kind: "table", head: hasHead ? cells(body[0]) : [], rows: (hasHead ? body.slice(1) : body).map(cells) });
    } else if (UL.test(line) || OL.test(line)) {
      flush();
      const re = UL.test(line) ? UL : OL;
      const items: Inline[][] = [];
      while (i < lines.length && re.test(lines[i].trim())) items.push(parseInline(lines[i++].trim().match(re)![1]));
      i--;
      blocks.push({ kind: re === UL ? "ul" : "ol", items });
    } else para.push(line);
  }
  flush();
  return doc;
}
