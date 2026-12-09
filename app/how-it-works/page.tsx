import { DocView } from "@/components/docs/doc-view";
import { readDoc } from "@/lib/server/docs";

/** A document page (content/docs); a bot button opens it with ?startapp=doc_how. */
export default function Page() {
  return <DocView id="how-it-works" docs={readDoc("how-it-works")} />;
}
