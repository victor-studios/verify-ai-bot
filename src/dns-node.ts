import { promises as dnsPromises } from "node:dns";
import type { Crawler, parseIp } from "@victor-studios/ai-crawlers";
import { verifyDns } from "@victor-studios/ai-crawlers/dns";

// Node's default resolver can retry for a long time. A client controls which IP's PTR record
// is looked up, so keep each query short: 2 s per try, 2 tries.
let resolver: InstanceType<typeof dnsPromises.Resolver> | undefined;

export async function verifyDnsIp(
  crawler: Crawler,
  ip: string,
  address: NonNullable<ReturnType<typeof parseIp>>,
): Promise<boolean | null> {
  resolver ??= new dnsPromises.Resolver({ timeout: 2000, tries: 2 });
  // Query the IPv4 PTR for an IPv4-mapped address.
  const lookupIp =
    address.version === 4
      ? [24, 16, 8, 0].map((shift) => (address.value >>> shift) & 255).join(".")
      : ip.trim().replace(/^\[|\]$/g, "").split("%", 1)[0];
  return (await verifyDns(crawler, lookupIp, { resolver })).verified;
}
