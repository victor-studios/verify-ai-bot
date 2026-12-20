import { promises as dnsPromises } from "node:dns";
import { readFile } from "node:fs/promises";
import { verifyRequest } from "@victor-studios/verify-ai-bot";
import { verifyAiBot as verifyExpress } from "@victor-studios/verify-ai-bot/express";
import { verifyAiBot as verifyFetch } from "@victor-studios/verify-ai-bot/fetch";
import { verifyAiBot as verifyHono } from "@victor-studios/verify-ai-bot/hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { crawlerFixture, gptBot, unrelatedIp } from "./fixtures.js";

const dns = dnsPromises.Resolver.prototype;
const url = "https://example.test/";

afterEach(() => vi.restoreAllMocks());

function fetchVerdict(options, headers) {
  return verifyFetch(options)(new Request(url, { headers: { "user-agent": gptBot.userAgent, ...headers } })).verdict;
}

describe("X-Forwarded-For", () => {
  it("ignores an address the client put in front of the proxy's entry", () => {
    // The client sends "X-Forwarded-For: <GPTBot IP>" and the proxy appends the real address.
    const forged = { "x-forwarded-for": `${gptBot.ipv4}, ${unrelatedIp}` };
    expect(fetchVerdict({ trustProxy: true }, forged)).toBe("spoofed");
    expect(fetchVerdict({ trustProxy: 1 }, forged)).toBe("spoofed");
    expect(fetchVerdict({ trustProxy: "X-Forwarded-For" }, forged)).toBe("spoofed");
  });

  it("counts trusted proxies from the right", () => {
    const chain = { "x-forwarded-for": `${gptBot.ipv4}, ${unrelatedIp}, 192.0.2.1` };
    expect(fetchVerdict({ trustProxy: 2 }, chain)).toBe("spoofed");
    expect(fetchVerdict({ trustProxy: 3 }, chain)).toBe("verified");
    // Fewer entries than trusted proxies: the chain did not come through them.
    expect(fetchVerdict({ trustProxy: 4 }, chain)).toBe("unverifiable");
  });

  it("is ignored unless trustProxy is set", () => {
    expect(fetchVerdict({}, { "x-forwarded-for": gptBot.ipv4 })).toBe("unverifiable");
    expect(fetchVerdict({ trustProxy: false }, { "x-forwarded-for": gptBot.ipv4 })).toBe("unverifiable");
    expect(fetchVerdict({ trustProxy: 0 }, { "x-forwarded-for": gptBot.ipv4 })).toBe("unverifiable");
  });

  it("joins repeated headers before picking the hop", async () => {
    const req = {
      headers: { "user-agent": gptBot.userAgent, "x-forwarded-for": [gptBot.ipv4, unrelatedIp] },
      socket: { remoteAddress: "127.0.0.1" },
    };
    const next = vi.fn();
    verifyExpress({ trustProxy: true })(req, {}, next);
    await vi.waitFor(() => expect(next).toHaveBeenCalled());
    expect(req.aiBot.verdict).toBe("spoofed");
  });

  it("strips ports and brackets from header addresses", () => {
    const { ipv6 } = crawlerFixture("googlebot");
    const googlebot = crawlerFixture("googlebot").userAgent;
    expect(fetchVerdict({ trustProxy: true }, { "x-forwarded-for": `${gptBot.ipv4}:443` })).toBe("verified");
    expect(
      verifyFetch({ trustProxy: "x-client-ip" })(
        new Request(url, { headers: { "user-agent": googlebot, "x-client-ip": `[${ipv6}]:443` } }),
      ).verdict,
    ).toBe("verified");
  });
});

describe("single-address headers", () => {
  it("refuse a list instead of guessing which entry to trust", () => {
    const header = { "x-client-ip": `${gptBot.ipv4}, ${unrelatedIp}` };
    expect(fetchVerdict({ trustProxy: "x-client-ip" }, header)).toBe("unverifiable");
  });

  it("make a missing header unverifiable, never verified", () => {
    expect(fetchVerdict({ trustProxy: "x-client-ip" }, {})).toBe("unverifiable");
  });
});

describe("options", () => {
  it.each([-1, 1.5, Number.NaN, "", "bad header", {}])("rejects trustProxy %s", (trustProxy) => {
    expect(() => verifyFetch({ trustProxy })).toThrow(TypeError);
    expect(() => verifyExpress({ trustProxy })).toThrow(TypeError);
    expect(() => verifyHono({ trustProxy })).toThrow(TypeError);
  });

  it("rejects an unknown onSpoofed action", () => {
    expect(() => verifyFetch({ onSpoofed: "deny" })).toThrow(TypeError);
  });
});

describe("User-Agents that name several crawlers", () => {
  const userAgent = `${gptBot.userAgent} meta-externalagent/1.1`;

  it("cannot hide a failed claim behind an unverifiable one", async () => {
    expect(await verifyRequest({ userAgent, ip: unrelatedIp })).toMatchObject({
      verdict: "spoofed",
      method: "ip-range",
      claimed: { id: "gptbot" },
    });
    expect(fetchVerdict({ getIp: () => unrelatedIp }, { "user-agent": userAgent })).toBe("spoofed");
  });

  it("are not spoofed when every checkable claim passes", async () => {
    const result = await verifyRequest({ userAgent, ip: gptBot.ipv4 });
    expect(result.verdict).not.toBe("spoofed");
  });
});

describe("reverse DNS", () => {
  const youBot = { userAgent: "YouBot", ip: unrelatedIp, dns: true };

  it("rejects a PTR name outside the operator's domain without a forward lookup", async () => {
    vi.spyOn(dns, "reverse").mockResolvedValue(["search.you.com.attacker.example"]);
    const resolve4 = vi.spyOn(dns, "resolve4").mockResolvedValue([unrelatedIp]);
    expect(await verifyRequest(youBot)).toMatchObject({ verdict: "spoofed", method: "reverse-dns" });
    expect(resolve4).not.toHaveBeenCalled();
  });

  it("requires the forward lookup to return the same address", async () => {
    vi.spyOn(dns, "reverse").mockResolvedValue(["crawl.search.you.com"]);
    vi.spyOn(dns, "resolve4").mockRejectedValue(Object.assign(new Error("timeout"), { code: "ETIMEOUT" }));
    expect(await verifyRequest(youBot)).toMatchObject({ verdict: "spoofed", method: "reverse-dns" });
  });

  it("treats a failed PTR lookup as a failed check", async () => {
    vi.spyOn(dns, "reverse").mockRejectedValue(Object.assign(new Error("not found"), { code: "ENOTFOUND" }));
    expect(await verifyRequest(youBot)).toMatchObject({ verdict: "spoofed", method: "reverse-dns" });
  });

  it("uses AAAA records for IPv6 clients", async () => {
    const ip = "2001:db8::5";
    const reverse = vi.spyOn(dns, "reverse").mockResolvedValue(["crawl.search.you.com"]);
    const resolve4 = vi.spyOn(dns, "resolve4").mockResolvedValue(["192.0.2.5"]);
    const resolve6 = vi.spyOn(dns, "resolve6").mockResolvedValue(["2001:0db8:0:0:0:0:0:5"]);
    expect(await verifyRequest({ ...youBot, ip })).toMatchObject({ verdict: "verified" });
    expect(reverse).toHaveBeenCalledWith(ip);
    expect(resolve4).not.toHaveBeenCalled();
    expect(resolve6).toHaveBeenCalledWith("crawl.search.you.com");
  });
});

describe("edge builds", () => {
  const dist = new URL("../dist/", import.meta.url);

  async function importGraph(entry, seen = new Set()) {
    if (seen.has(entry)) return seen;
    seen.add(entry);
    const source = await readFile(new URL(entry, dist), "utf8");
    for (const [, specifier] of source.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
      if (specifier.startsWith("./")) await importGraph(specifier.slice(2), seen);
      else seen.add(specifier);
    }
    return seen;
  }

  it.each(["fetch.js", "next.js"])("%s never loads DNS code", async (entry) => {
    const graph = [...(await importGraph(entry))];
    expect(graph.filter((name) => /dns|^node:|^#/.test(name))).toEqual([]);
  });

  it("maps #dns to a no-op outside Node", async () => {
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    expect(pkg.imports["#dns"]).toEqual({ node: "./dist/dns-node.js", default: "./dist/dns-disabled.js" });
    const { verifyDnsIp } = await import(new URL("dns-disabled.js", dist).href);
    expect(await verifyDnsIp()).toBeNull();
  });
});
