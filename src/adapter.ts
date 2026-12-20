import type { VerificationResult } from "./ip-range.js";

export type SpoofedAction = "block" | "tag";

/** true trusts X-Forwarded-For. A string names a trusted proxy's client-IP header. */
export type TrustProxy = boolean | string;

export interface AdapterOptions {
  /** Defaults to tag. Only spoofed requests can be blocked. */
  onSpoofed?: SpoofedAction;
  /** Defaults to false. Enable only behind a proxy that controls the chosen header. */
  trustProxy?: TrustProxy;
}

export interface NodeAdapterOptions extends AdapterOptions {
  dns?: boolean;
}

export interface WebAdapterOptions<RequestType = Request> extends AdapterOptions {
  /** Read a client IP supplied by the runtime or other trusted connection metadata. */
  getIp?: (request: RequestType) => string | null | undefined;
}

export const blockedMessage = "AI crawler verification failed";

export function shouldBlock(result: VerificationResult, options: AdapterOptions): boolean {
  return options.onSpoofed === "block" && result.verdict === "spoofed";
}

export function clientIp(
  trustProxy: TrustProxy | undefined,
  getHeader: (name: string) => string | string[] | null | undefined,
  getPeerIp: () => string | null | undefined,
): string | null | undefined {
  if (!trustProxy) return getPeerIp();

  const name = trustProxy === true ? "x-forwarded-for" : trustProxy.toLowerCase();
  const header = getHeader(name);
  if (name === "x-forwarded-for") {
    const chain = Array.isArray(header) ? header[0] : header;
    return chain?.split(",", 1)[0]?.trim();
  }

  return typeof header === "string" && !header.includes(",") ? header.trim() : null;
}
