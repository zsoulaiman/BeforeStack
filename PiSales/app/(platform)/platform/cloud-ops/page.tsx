import { AgentChat } from "./components/AgentChat";

export const metadata = {
  title: "Cloud Operations — PiSales",
  description: "Multi-agent cloud operations console (Diana coordinates FinOps, SRE, Network, Security, Compliance, Platform Engineering and Solutions Architect specialists).",
};

export default function CloudOpsPage() {
  return (
    <div className="h-[calc(100vh-72px)] min-h-0 w-full">
      <AgentChat />
    </div>
  );
}
