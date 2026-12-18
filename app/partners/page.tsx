import { DocView } from "@/components/docs/doc-view";
import { readDoc } from "@/lib/server/docs";

/** The partner program's rules (content/docs); opened from the PRO commission card, or by a bot button with ?startapp=doc_partners. */
export default function Page() {
  return <DocView id="partners" docs={readDoc("partners")} />;
}
