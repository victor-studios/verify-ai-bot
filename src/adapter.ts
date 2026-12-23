import { claimedCrawlers, type VerificationResult } from "./ip-range.js";
import { checkPurposes, isPurposeBlocked, type Purpose } from "./policy.js";

export type SpoofedAction = "block" | "tag";

/**
 * Where the client IP comes from. Defaults to false: the connection's own address.
 * - `true` or `1`: the last (rightmost) X-Forwarded-For entry, the one your proxy appended.
 * - A number n: the nth X-Forwarded-For entry from the right, for n trusted proxies in a row.
 * - A header name: that header, which must hold exactly one address set by your proxy.
 */
export type TrustProxy = boolean | number | string;

export interface AdapterOptions {
  /** What to do with spoofed requests. Defaults to tag. */
  onSpoofed?: SpoofedAction;
  /**
   * Answer crawlers with a 403 when all their documented purposes are listed, for example
   * ["training", "dataset"]. "other" is ignored next to a more specific purpose. They can still read /robots.txt. Defaults to blocking none.
   */
  blockPurposes?: readonly Purpose[];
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

export const blockedMessage = "This crawler is not allowed";

const forwardedFor = "x-forwarded-for";
const headerName = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** @param path The request path, with or without a query string. */
export function shouldBlock(
  result: VerificationResult,
  options: AdapterOptions,
  path: string,
  userAgent: string | null | undefined,
): boolean {
  if (options.onSpoofed === "block" && result.verdict === "spoofed") return true;
  // Check every crawler named, so adding the name of an allowed one does not lift the block.
  if (!claimedCrawlers(userAgent).some((crawler) => isPurposeBlocked(crawler, options.blockPurposes))) return false;
  // RFC 9309 lets a crawler that gets a 4xx for robots.txt fetch everything, so keep it readable.
  return path.split("?", 1)[0] !== "/robots.txt";
}

/** Throws on a trustProxy value that would silently pick the wrong address. */
export function checkOptions(options: AdapterOptions): void {
  const { trustProxy, onSpoofed, blockPurposes } = options;
  checkPurposes(blockPurposes);
  if (onSpoofed !== undefined && onSpoofed !== "block" && onSpoofed !== "tag") {
    throw new TypeError(`onSpoofed must be "block" or "tag", got ${String(onSpoofed)}`);
  }
  if (trustProxy === undefined || typeof trustProxy === "boolean") return;
  if (typeof trustProxy === "number" && Number.isInteger(trustProxy) && trustProxy >= 0) return;
  if (typeof trustProxy === "string" && headerName.test(trustProxy)) return;
  throw new TypeError(
    `trustProxy must be a boolean, a whole number of proxies or a header name, got ${String(trustProxy)}`,
  );
}

export function clientIp(
  trustProxy: TrustProxy | undefined,
  getHeader: (name: string) => string | string[] | null | undefined,
  getPeerIp: () => string | null | undefined,
): string | null | undefined {
  if (!trustProxy) return getPeerIp();

  const name = typeof trustProxy === "string" ? trustProxy.toLowerCase() : forwardedFor;
  const header = getHeader(name);
  const value = Array.isArray(header) ? header.join(",") : header;
  if (typeof value !== "string") return null;

  if (name !== forwardedFor) return value.includes(",") ? null : stripPort(value);

  // Each proxy appends the address it received the request from, so only entries counted
  // from the right were written by proxies you trust. Entries to their left are whatever
  // the client sent and must never be used.
  const hops = typeof trustProxy === "number" ? trustProxy : 1;
  const chain = value.split(",");
  return chain.length < hops ? null : stripPort(chain[chain.length - hops]);
}

/** "[2001:db8::1]:443" and "192.0.2.1:443" become the bare address. */
function stripPort(value: string): string {
  const text = value.trim();
  const bracketed = /^\[([^\]]+)\](?::\d{1,5})?$/.exec(text);
  if (bracketed) return bracketed[1];
  const ipv4 = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(text);
  return ipv4 ? ipv4[1] : text;
}
