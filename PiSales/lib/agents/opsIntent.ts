/**
 * Lightweight router that decides whether a Diana chat message is a *cloud
 * operations* question (live FinOps / SRE / Network / Security / Compliance /
 * Platform Engineering) that should be handled by the multi-agent backend
 * (`/api/agents/chat/stream`) with an inline trace card — versus a normal
 * presales/architecture conversation that Diana handles natively.
 *
 * The backend coordinator does the authoritative specialist routing (and can
 * still return "out of scope"); this detector only gates which pipeline a
 * message enters. It biases toward *operational questions about the user's own
 * environment* so it never hijacks generic pricing or design Q&A.
 */

// A pure design/build request stays with Diana's native design flow.
const DESIGN_RE = /\b(design|build|create|generate|provision|scaffold|architect|draw|diagram|blueprint|wireframe)\b/;

// Cues that a question is about the user's *live* environment.
const LIVE_CUE_RE =
  /\b(our|my|we|us|prod|production|staging|dev\b|this (month|week|quarter|year)|last (month|week|quarter|year)|currently|right now|now\b|today|yesterday|account|project|environment|env\b|tenant|workload|cluster|fleet|expir\w*)\b|\b([a-z0-9-]+\.){1,}[a-z]{2,}\b/;

// Strong, unambiguous operational signals — route even without a live cue.
const STRONG_OPS_RE =
  /\b(incident|outage|downtime|over[-\s]?privileged|cve|misconfigur\w*|config(uration)? drift|posture drift|cost anomal\w*|spend (spike|jump|anomal\w*)|slo breach|sla breach|error rate|p9[59])\b/;

// Per-domain keyword signals (need a live cue to route).
const DOMAIN_RES: Record<string, RegExp> = {
  finops:
    /\b(cost|costs|spend|spending|billing|invoice|budget|untagged|idle|rightsiz\w*|savings plan|committed use|reservation|forecast|chargeback|showback)\b/,
  sre: /\b(latency|throughput|saturation|uptime|availability|reliability|alert|on-?call|slo|sla|error rate|p9[59]|incident|outage|cpu|memory|disk)\b/,
  network:
    /\b(dns|tls|ssl|cert|certificate|firewall|security group|connectivity|packet loss|bgp|cdn|ingress|egress|load balancer|nat gateway|peering)\b/,
  security:
    /\b(iam|permission|privilege|public(ly)?\s+(access|expos\w*)|exposed|vulnerabilit\w*|cve|secret|key rotation|mfa|attack surface|posture|misconfig\w*)\b/,
  compliance:
    /\b(complian\w*|audit|cis benchmark|benchmark|pci|hipaa|soc ?2|gdpr|iso ?27001|governance|control|violation|guardrail)\b/,
  platform_eng:
    /\b(ci\/?cd|pipeline|deploy\w*|rollback|terraform|iac|drift|runner|build (failing|failed|broken)|kubernetes|k8s|helm|gitops|argo)\b/,
};

/** Which ops domains a message touches (best-effort, may be empty). */
export function detectOpsDomains(message: string): string[] {
  const m = (message || "").toLowerCase();
  const out: string[] = [];
  for (const [id, re] of Object.entries(DOMAIN_RES)) {
    if (re.test(m)) out.push(id);
  }
  return out;
}

/** Decide whether to route this message to the multi-agent ops backend. */
export function detectOpsIntent(message: string): boolean {
  const m = (message || "").toLowerCase().trim();
  if (!m) return false;

  if (STRONG_OPS_RE.test(m)) return true;

  const domains = detectOpsDomains(m);
  if (domains.length === 0) return false;

  // A pure design request that merely name-drops a domain word (e.g. "design a
  // network with a load balancer") stays with Diana's native design flow.
  if (DESIGN_RE.test(m) && !LIVE_CUE_RE.test(m)) return false;

  return LIVE_CUE_RE.test(m);
}
