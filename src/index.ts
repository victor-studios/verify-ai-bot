import { parseIp } from "@victor-studios/ai-crawlers";
import { verifyDnsIp } from "#dns";
import {
  checkIpRange,
  claimedCrawlers,
  pickResult,
  type RequestIdentity,
  type VerificationResult,
} from "./ip-range.js";

export type { RequestIdentity, Verdict, VerificationMethod, VerificationResult } from "./ip-range.js";
export { type Purpose, robotsTxt } from "./policy.js";
export type { AdapterOptions, SpoofedAction, TrustProxy } from "./adapter.js";

export interface VerifyRequestOptions extends RequestIdentity {
  /** Enable forward-confirmed reverse DNS in Node.js. Defaults to false. */
  dns?: boolean;
}

export async function verifyRequest({
  userAgent,
  ip,
  dns = false,
}: VerifyRequestOptions): Promise<VerificationResult> {
  const address = ip == null ? null : parseIp(ip);
  const results: VerificationResult[] = [];

  for (const claimed of claimedCrawlers(userAgent)) {
    let result = checkIpRange(claimed, ip);
    if (dns && ip != null && address && result.verdict !== "verified" && claimed.verification.reverseDns.length) {
      const verified = await verifyDnsIp(claimed, ip, address);
      if (verified != null) {
        result = { claimed, verdict: verified ? "verified" : "spoofed", method: "reverse-dns" };
      }
    }
    // One failed claim is enough; skip the remaining lookups.
    if (result.verdict === "spoofed") return result;
    results.push(result);
  }

  return pickResult(results);
}
