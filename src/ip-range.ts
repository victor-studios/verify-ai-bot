import { type Crawler, hasIpRanges, isVerifiedIp, matchAll, parseIp } from "@victor-studios/ai-crawlers";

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

export const notABot: VerificationResult = Object.freeze({ claimed: null, verdict: "not-a-bot", method: null });

/** Every crawler the User-Agent names, the most specific token first. */
export function claimedCrawlers(userAgent: string | null | undefined): Crawler[] {
  return matchAll(userAgent);
}

export function checkIpRange(claimed: Crawler, ip: string | null | undefined): VerificationResult {
  if (!hasIpRanges(claimed) || ip == null || !parseIp(ip)) {
    return { claimed, verdict: "unverifiable", method: null };
  }
  return { claimed, verdict: isVerifiedIp(claimed, ip) ? "verified" : "spoofed", method: "ip-range" };
}

/**
 * A User-Agent can name several crawlers. Each claim is checked, and any failed claim makes
 * the request spoofed, so adding a second, unverifiable token cannot hide a failed one.
 */
export function pickResult(results: VerificationResult[]): VerificationResult {
  return results.find((result) => result.verdict === "spoofed") ?? results[0] ?? notABot;
}

export function verifyByIpRange({ userAgent, ip }: RequestIdentity): VerificationResult {
  return pickResult(claimedCrawlers(userAgent).map((claimed) => checkIpRange(claimed, ip)));
}
