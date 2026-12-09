// Server only: reads a document from content/docs. The pages are static, so this runs at build time (and per request in dev).
import { readFileSync } from "node:fs";
import path from "node:path";
import { docMeta, langFile, parseDoc, type DocId, type DocSet } from "@/lib/docs";

const read = (file: string) => parseDoc(readFileSync(path.join(process.cwd(), "content", "docs", file), "utf8"));

/** Both languages of a file under content/docs ("agent-info.md" and "agent-info.en.md"). */
export function readDocFile(file: string): DocSet {
  return { fa: read(langFile(file, "fa")), en: read(langFile(file, "en")) };
}

/** Both languages, so the page can follow the app's language without another request. */
export function readDoc(id: DocId): DocSet {
  return readDocFile(docMeta(id).file);
}
