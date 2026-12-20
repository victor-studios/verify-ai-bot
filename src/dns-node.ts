import type { Crawler, parseIp } from "@victor-studios/ai-crawlers";
import { verifyDns } from "@victor-studios/ai-crawlers/dns";

export async function verifyDnsIp(
  crawler: Crawler,
  ip: string,
  address: NonNullable<ReturnType<typeof parseIp>>,
): Promise<boolean | null> {
  // Query the IPv4 PTR for an IPv4-mapped address.
  const lookupIp =
    address.version === 4
      ? [24, 16, 8, 0].map((shift) => (address.value >>> shift) & 255).join(".")
      : ip.trim().replace(/^\[|\]$/g, "").split("%", 1)[0];
  return (await verifyDns(crawler, lookupIp)).verified;
}
