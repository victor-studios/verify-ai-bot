import { parseIp } from "@victor-studios/ai-crawlers";
import { verifyDnsIp } from "#dns";
import { type RequestIdentity, type VerificationResult, verifyByIpRange } from "./ip-range.js";

export type { RequestIdentity, Verdict, VerificationMethod, VerificationResult } from "./ip-range.js";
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
  const result = verifyByIpRange({ userAgent, ip });
  const { claimed } = result;
  if (
    !dns ||
    !claimed?.verification.reverseDns.length ||
    result.verdict === "verified" ||
    ip == null
  ) {
    return result;
  }

  const address = parseIp(ip);
  if (!address) return result;

  const verified = await verifyDnsIp(claimed, ip, address);
  if (verified == null) return result;

  return {
    ...result,
    verdict: verified ? "verified" : "spoofed",
    method: "reverse-dns",
  };
}
