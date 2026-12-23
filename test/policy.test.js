import { crawlers } from "@victor-studios/ai-crawlers";
import { robotsTxt } from "@victor-studios/verify-ai-bot";
import { verifyAiBot as verifyExpress } from "@victor-studios/verify-ai-bot/express";
import { verifyAiBot as verifyFastify } from "@victor-studios/verify-ai-bot/fastify";
import { verifyAiBot as verifyFetch } from "@victor-studios/verify-ai-bot/fetch";
import { verifyAiBot as verifyHono } from "@victor-studios/verify-ai-bot/hono";
import { verifyAiBot as verifyNext } from "@victor-studios/verify-ai-bot/next";
import Fastify from "fastify";
import { Hono } from "hono";
import { NextRequest } from "next/server.js";
import { expect, it, vi } from "vitest";
import { crawlerFixture, gptBot } from "./fixtures.js";

const site = "https://example.test";
const blockPurposes = ["training", "dataset"];

function blocked(userAgent, path = "/", options = { blockPurposes }) {
  const verify = verifyFetch({ getIp: () => gptBot.ipv4, ...options });
  return verify(new Request(site + path, { headers: { "user-agent": userAgent } })).blocked;
}

it("blocks crawlers whose every purpose is listed, verified or not", () => {
  expect(blocked(gptBot.userAgent)).toBe(true);
  expect(blocked("AI2Bot")).toBe(true);
  expect(blocked("CCBot/2.0")).toBe(true);
  expect(blocked("OAI-SearchBot/1.3")).toBe(false);
  expect(blocked("Mozilla/5.0")).toBe(false);
});

it("lets through a crawler that also has an allowed purpose", () => {
  expect(blocked(crawlerFixture("applebot").userAgent)).toBe(false);
  expect(blocked(crawlerFixture("applebot").userAgent, "/", { blockPurposes: ["training", "search"] })).toBe(true);
});

it("ignores the purpose other next to a specific one", () => {
  expect(blocked("Amazonbot/0.1")).toBe(true);
  expect(blocked("meta-externalagent/1.1")).toBe(true);
  expect(blocked("GoogleOther")).toBe(false);
  expect(blocked("GoogleOther", "/", { blockPurposes: ["other"] })).toBe(true);
  expect(blocked("Amazonbot/0.1", "/", { blockPurposes: ["other"] })).toBe(false);
});

it("cannot be avoided by adding the name of an allowed crawler", () => {
  for (const userAgent of ["GPTBot OAI-SearchBot", "OAI-SearchBot GPTBot", "CCBot Applebot"]) {
    expect(blocked(userAgent)).toBe(true);
  }
});

it("does not block an allowed crawler because its real User-Agent mentions another", () => {
  const allowed = crawlers.filter(({ purposes }) => !purposes.includes("training") && !purposes.includes("dataset"));
  for (const userAgent of allowed.flatMap((crawler) => crawler.userAgent.examples)) {
    expect(blocked(userAgent), userAgent).toBe(false);
  }
});

it("blocks nothing by default", () => {
  expect(blocked(gptBot.userAgent, "/", {})).toBe(false);
  expect(blocked(gptBot.userAgent, "/", { blockPurposes: [] })).toBe(false);
});

it("keeps robots.txt readable for blocked crawlers, but not for spoofed ones", () => {
  expect(blocked(gptBot.userAgent, "/robots.txt?v=1")).toBe(false);
  expect(blocked(gptBot.userAgent, "/docs/robots.txt")).toBe(true);
  const spoofed = { blockPurposes, onSpoofed: "block", getIp: () => "1.2.3.4" };
  expect(blocked(gptBot.userAgent, "/robots.txt", spoofed)).toBe(true);
});

it("applies the policy in every adapter", async () => {
  const headers = { "user-agent": gptBot.userAgent };

  const hono = new Hono();
  hono.use(verifyHono({ blockPurposes, getIp: () => gptBot.ipv4 }));
  hono.get("*", (context) => context.text("ok"));
  expect((await hono.request("/", { headers })).status).toBe(403);
  expect((await hono.request("/robots.txt", { headers })).status).toBe(200);

  const next = verifyNext({ blockPurposes, getIp: () => gptBot.ipv4 });
  expect(next(new NextRequest(`${site}/`, { headers })).status).toBe(403);
  expect(next(new NextRequest(`${site}/robots.txt`, { headers })).status).toBe(200);

  const fastify = Fastify();
  try {
    await fastify.register(verifyFastify, { blockPurposes });
    fastify.get("/*", () => "ok");
    expect((await fastify.inject({ url: "/", headers })).statusCode).toBe(403);
    expect((await fastify.inject({ url: "/robots.txt", headers })).statusCode).toBe(200);
  } finally {
    await fastify.close();
  }

  // Inside a mounted app, req.url loses its prefix, so /docs/robots.txt looks like /robots.txt.
  const run = async (req) => {
    const next = vi.fn();
    const res = { setHeader: vi.fn(), end: vi.fn() };
    verifyExpress({ blockPurposes })({ headers, socket: { remoteAddress: gptBot.ipv4 }, ...req }, res, next);
    await vi.waitFor(() => expect(next.mock.calls.length + res.end.mock.calls.length).toBe(1));
    return res.statusCode ?? 200;
  };
  expect(await run({ url: "/" })).toBe(403);
  expect(await run({ url: "/robots.txt" })).toBe(200);
  expect(await run({ url: "/robots.txt", originalUrl: "/docs/robots.txt" })).toBe(403);
});

it("rejects a purpose that does not exist", () => {
  expect(() => verifyFetch({ blockPurposes: ["trainning"] })).toThrow(/Unknown purpose trainning/);
  expect(() => verifyFetch({ blockPurposes: "training" })).toThrow(/must be an array/);
  expect(() => robotsTxt(["trainning"])).toThrow(/Unknown purpose/);
});

it("writes the matching robots.txt group", () => {
  const text = robotsTxt(blockPurposes);
  expect(text).toMatch(/^User-agent: GPTBot$/m);
  expect(text).toMatch(/^User-agent: Google-Extended$/m);
  expect(text).not.toMatch(/^User-agent: (Applebot|OAI-SearchBot|Googlebot)$/m);
  expect(text.endsWith("\nDisallow: /\n")).toBe(true);
  expect(robotsTxt([])).toBe("");
});
