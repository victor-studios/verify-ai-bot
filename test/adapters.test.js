import { once } from "node:events";
import { createServer } from "node:http";
import { verifyAiBot as verifyExpress } from "@victor-studios/verify-ai-bot/express";
import { verifyAiBot as verifyFastify } from "@victor-studios/verify-ai-bot/fastify";
import { verifyAiBot as verifyFetch } from "@victor-studios/verify-ai-bot/fetch";
import { verifyAiBot as verifyHono } from "@victor-studios/verify-ai-bot/hono";
import { verifyAiBot as verifyNext } from "@victor-studios/verify-ai-bot/next";
import connect from "connect";
import express from "express";
import Fastify from "fastify";
import { Hono } from "hono";
import { NextRequest } from "next/server.js";
import { expect, it } from "vitest";
import { gptBot, unrelatedIp } from "./fixtures.js";

const url = "https://example.test/";
const headers = {
  "user-agent": gptBot.userAgent,
  // The proxy appended the crawler's address; the entry before it came from the client.
  "x-forwarded-for": `192.0.2.1, ${gptBot.ipv4}`,
  "x-client-ip": gptBot.ipv4,
};

it("Express ignores X-Forwarded-For even when Express itself trusts it", async () => {
  const app = express();
  app.set("trust proxy", true);
  app.use(verifyExpress());
  app.get("/", (req, res) => res.send(req.aiBot.verdict));
  const server = createServer(app).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`, { headers });
    expect(await response.text()).toBe("spoofed");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

it("Connect accepts X-Forwarded-For when explicitly trusted and blocks a mismatch", async () => {
  const app = connect();
  app.use(verifyExpress({ trustProxy: true, onSpoofed: "block" }));
  app.use((req, res) => res.end(req.aiBot.verdict));
  const server = createServer(app).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const localUrl = `http://127.0.0.1:${server.address().port}/`;
    const verified = await fetch(localUrl, { headers });
    expect(await verified.text()).toBe("verified");
    const blocked = await fetch(localUrl, { headers: { ...headers, "x-forwarded-for": unrelatedIp } });
    expect(blocked.status).toBe(403);
    await blocked.text();
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

it("Fastify runs the hook on routes registered after the plugin", async () => {
  const app = Fastify({ trustProxy: true });
  try {
    await app.register(verifyFastify, { onSpoofed: "block" });
    app.get("/", (req) => req.aiBot.verdict);
    const response = await app.inject({ url: "/", headers, remoteAddress: unrelatedIp });
    expect(response.statusCode).toBe(403);
    const accepted = await app.inject({ url: "/", headers, remoteAddress: gptBot.ipv4 });
    expect(accepted.body).toBe("verified");
  } finally {
    await app.close();
  }
});

it("Hono stores the verdict in the request context", async () => {
  const app = new Hono();
  app.use(verifyHono({ trustProxy: "X-Client-IP" }));
  app.get("/", (context) => context.text(context.get("aiBot").verdict));
  const response = await app.request("/", { headers });
  expect(await response.text()).toBe("verified");
});

it("Next overwrites the upstream verdict header and can return a 403", () => {
  const request = new NextRequest(url, { headers: { ...headers, "x-ai-bot-verdict": "verified" } });
  const options = { getIp: () => unrelatedIp };
  const tagged = verifyNext(options)(request);
  expect(tagged.headers.get("x-middleware-request-x-ai-bot-verdict")).toBe("spoofed");
  expect(verifyNext({ ...options, onSpoofed: "block" })(request).status).toBe(403);
});

it("Fetch returns an IP-only verdict and leaves the HTTP response to the caller", () => {
  const request = new Request(url, { headers });
  expect(verifyFetch({ onSpoofed: "block" })(request)).toMatchObject({
    verdict: "unverifiable",
    blocked: false,
  });
  expect(verifyFetch({ onSpoofed: "block", getIp: () => unrelatedIp })(request)).toMatchObject({
    verdict: "spoofed",
    blocked: true,
  });
  expect(verifyFetch({ trustProxy: "x-client-ip" })(request)).toMatchObject({
    verdict: "verified",
    blocked: false,
  });
  expect(verifyFetch({ trustProxy: true })(new Request(url, {
    headers: { ...headers, "user-agent": "Kagibot" },
  }))).toMatchObject({ verdict: "unverifiable", blocked: false });
});
