import { type Crawler, hasIpRanges, isVerifiedIp, match, parseIp } from "@victor-studios/ai-crawlers";

export type Verdict = "verified" | "spoofed" | "unverifiable" | "not-a-bot";
export type VerificationMethod = "ip-range" | "reverse-dns" | null;

export interface VerificationResult {
  /** The crawler claimed by the User-Agent, regardless of the verdict. */
  claimed: Crawler | null;
  verdict: Verdict;
  method: VerificationMethod;
}

export interface RequestIdentity {
  userAgent?: string | null;
  ip?: string | null;
}

export function verifyByIpRange({ userAgent, ip }: RequestIdentity): VerificationResult {
  const claimed = match(userAgent);
  if (!claimed) return { claimed, verdict: "not-a-bot", method: null };

  if (!hasIpRanges(claimed) || ip == null || !parseIp(ip)) {
    return { claimed, verdict: "unverifiable", method: null };
  }

  return {
    claimed,
    verdict: isVerifiedIp(claimed, ip) ? "verified" : "spoofed",
    method: "ip-range",
  };
}
