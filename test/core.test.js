import { promises as dnsPromises } from "node:dns";
import { verifyRequest } from "@victor-studios/verify-ai-bot";
import { afterEach, describe, expect, it, vi } from "vitest";
import { crawlerFixture, gptBot, unrelatedIp } from "./fixtures.js";

// The library queries through its own Resolver instance.
const dns = dnsPromises.Resolver.prototype;

afterEach(() => vi.restoreAllMocks());

describe("verifyRequest", () => {
  it.each(["gptbot", "claudebot", "googlebot", "perplexitybot"])(
    "checks %s against its published IPv4 ranges",
    async (id) => {
      const { userAgent, ipv4 } = crawlerFixture(id);
      const result = await verifyRequest({ userAgent, ip: ipv4 });
      expect(result).toMatchObject({ verdict: "verified", method: "ip-range", claimed: { id } });
      expect(await verifyRequest({ userAgent, ip: unrelatedIp })).toMatchObject({
        verdict: "spoofed",
        method: "ip-range",
        claimed: { id },
      });
    },
  );

  it("checks native IPv6 ranges", async () => {
    const { userAgent, ipv6 } = crawlerFixture("googlebot");
    expect(await verifyRequest({ userAgent, ip: ipv6 })).toMatchObject({
      verdict: "verified",
      method: "ip-range",
    });
    expect(await verifyRequest({ userAgent, ip: "2001:db8::1" })).toMatchObject({
      verdict: "spoofed",
      method: "ip-range",
    });
  });

  it("treats IPv4-mapped IPv6 addresses as IPv4", async () => {
    const { userAgent, ipv4 } = gptBot;
    const words = ipv4.split(".").map(Number);
    const mappedHex = words[0] * 256 + words[1];
    const mappedTail = words[2] * 256 + words[3];
    for (const ip of [`::ffff:${ipv4}`, `::ffff:${mappedHex.toString(16)}:${mappedTail.toString(16)}`]) {
      expect(await verifyRequest({ userAgent, ip })).toMatchObject({ verdict: "verified" });
    }
    expect(await verifyRequest({ userAgent, ip: `::ffff:${unrelatedIp}` })).toMatchObject({
      verdict: "spoofed",
    });
  });

  it("distinguishes unknown agents, missing methods and unusable addresses", async () => {
    expect(await verifyRequest({ userAgent: "Mozilla/5.0", ip: unrelatedIp })).toEqual({
      claimed: null,
      verdict: "not-a-bot",
      method: null,
    });
    expect(await verifyRequest({ userAgent: "meta-externalagent", ip: unrelatedIp, dns: true }))
      .toMatchObject({ verdict: "unverifiable", method: null, claimed: { id: "meta-externalagent" } });
    for (const ip of [undefined, "garbage"]) {
      expect(await verifyRequest({ userAgent: gptBot.userAgent, ip })).toMatchObject({
        verdict: "unverifiable",
        method: null,
        claimed: { id: "gptbot" },
      });
    }
  });

  it("only does DNS when enabled and confirms the forward lookup", async () => {
    const reverse = vi.spyOn(dns, "reverse").mockResolvedValue(["host.search.you.com"]);
    const resolve4 = vi.spyOn(dns, "resolve4").mockResolvedValue([unrelatedIp]);
    const request = { userAgent: "YouBot", ip: `::ffff:${unrelatedIp}` };
    expect(await verifyRequest(request)).toMatchObject({ verdict: "unverifiable", method: null });
    expect(reverse).not.toHaveBeenCalled();
    expect(await verifyRequest({ ...request, dns: true })).toMatchObject({
      verdict: "verified",
      method: "reverse-dns",
    });
    expect(reverse).toHaveBeenCalledWith(unrelatedIp);
    expect(resolve4).toHaveBeenCalledWith("host.search.you.com");
    resolve4.mockResolvedValue(["192.0.2.1"]);
    expect(await verifyRequest({ ...request, dns: true })).toMatchObject({
      verdict: "spoofed",
      method: "reverse-dns",
    });
  });

  it("uses DNS as a fallback after an IP-range miss", async () => {
    const reverse = vi.spyOn(dns, "reverse").mockResolvedValue(["host.googlebot.com"]);
    vi.spyOn(dns, "resolve4").mockResolvedValue([unrelatedIp]);
    const { userAgent, ipv4 } = crawlerFixture("googlebot");
    expect(await verifyRequest({ userAgent, ip: ipv4, dns: true })).toMatchObject({
      verdict: "verified",
      method: "ip-range",
    });
    expect(reverse).not.toHaveBeenCalled();
    expect(await verifyRequest({ userAgent, ip: unrelatedIp, dns: true })).toMatchObject({
      verdict: "verified",
      method: "reverse-dns",
    });
  });
});
