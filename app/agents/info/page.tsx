import { AGENT_INFO_FILE } from "@/lib/docs";
import { readDocFile } from "@/lib/server/docs";
import { AgentInfoDoc } from "@/components/trader/agent-info-doc";

/** How XENO trades, as a document (content/docs/agent-info.md); Agent → Agent info opens it, Telegram's Back returns. */
export default function Page() {
  return <AgentInfoDoc docs={readDocFile(AGENT_INFO_FILE)} />;
}
