import { DocView } from "@/components/docs/doc-view";
import { readDoc } from "@/lib/server/docs";

/** A document page (content/docs); a bot button opens it with ?startapp=doc_terms. */
export default function Page() {
  return <DocView id="terms" docs={readDoc("terms")} />;
}
