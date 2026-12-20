# @victor-studios/verify-ai-bot

Find out whether a request really came from the AI crawler named in its User-Agent. The library checks the client IP against operator-published ranges and can also run forward-confirmed reverse DNS in Node.js.

## Install

```sh
npm install @victor-studios/verify-ai-bot
```

The package is ESM with TypeScript declarations. The minimum Node.js version is 20. Install only the framework you use.

## Core API

```ts
import { verifyRequest } from "@victor-studios/verify-ai-bot";

const { claimed, verdict, method } = await verifyRequest({
  userAgent: req.headers["user-agent"],
  ip: req.socket.remoteAddress,
});
```

`claimed` is the matching crawler record from the data package, or `null`. Use `verdict` to determine whether the claim was verified.

| Verdict | Meaning |
| --- | --- |
| `verified` | The IP matched a published range or passed forward-confirmed reverse DNS. |
| `spoofed` | A recognized crawler claim failed the available checks. |
| `unverifiable` | No applicable check ran. The operator may publish no verification method, the source IP may be missing or invalid, or the operator may publish only a DNS rule while DNS is disabled or unavailable. |
| `not-a-bot` | The User-Agent matched no crawler in the data package. |

`method` is `"ip-range"`, `"reverse-dns"`, or `null` when no check ran. Pass `dns: true` in Node.js to try DNS when an IP range check cannot verify a claim and the operator publishes a DNS rule. The DNS check requires both a documented hostname suffix and a forward lookup that returns the client IP. DNS lookup failures count as a failed check.

## Client IP and trusted proxies

**Forwarding headers, including `X-Forwarded-For`, are ignored by default.** Express and Fastify use the socket's remote address by default, independently of their framework proxy settings. Hono, Next.js, and the Fetch adapter can get an address from trusted runtime metadata via `getIp`.

Set `trustProxy: true` to use the first address in `X-Forwarded-For`. Set `trustProxy: "header-name"` to use a header controlled by your proxy. Enable either option only if the app is reachable exclusively through trusted ingress that sanitizes the chosen header and supplies the client IP. A client-controlled header can make a forged crawler claim appear verified. When `trustProxy` is enabled, a missing or invalid header yields `unverifiable` for a recognized crawler.

Pass a trusted connection address to the core API. Framework adapters default to `onSpoofed: "tag"`. Use `onSpoofed: "block"` for a 403 on `spoofed` requests. The Fetch adapter exposes the decision as `blocked` for your handler to apply.

## Express

```ts
import express from "express";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/express";
const app = express();
app.use(verifyAiBot({ onSpoofed: "block" }));
app.listen(3000);
```

The result is available as `req.aiBot`. This middleware also works with Connect. In Node.js, enable optional DNS with `dns: true`.

## Fastify

```ts
import Fastify from "fastify";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/fastify";
const app = Fastify();
await app.register(verifyAiBot, { onSpoofed: "block" });
app.get("/", (req) => ({ verdict: req.aiBot?.verdict }));
```

In Node.js, enable optional DNS with `dns: true`.

## Hono

```ts
import { Hono } from "hono";
import { verifyAiBot, type VerifyAiBotEnv } from "@victor-studios/verify-ai-bot/hono";
const app = new Hono<VerifyAiBotEnv>();
app.use(verifyAiBot({ trustProxy: "x-client-ip", onSpoofed: "block" }));
app.get("/", (c) => c.json(c.get("aiBot")));
```

Here `x-client-ip` is supplied by trusted ingress. In Node.js, you can also pass `dns: true`.

## Next.js Edge middleware

```ts
import type { NextRequest } from "next/server";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/next";
const verify = verifyAiBot({ trustProxy: "x-client-ip" });
export function middleware(request: NextRequest) { return verify(request); }
export const config = { matcher: "/:path*" };
```

Use this in `middleware.ts` with a trusted ingress header. The adapter checks IP ranges and sets `x-ai-bot-verdict` on the request forwarded to your route. Read the verdict header only on routes covered by middleware.

## Fetch on Cloudflare Workers

```ts
import { verifyAiBot } from "@victor-studios/verify-ai-bot/fetch";
const verify = verifyAiBot({ trustProxy: "cf-connecting-ip", onSpoofed: "block" });
export default { fetch(request: Request) {
  return new Response(null, { status: verify(request).blocked ? 403 : 200 });
} };
```

The example uses a client IP header supplied by Cloudflare. The Fetch adapter checks IP ranges and returns the full result with `blocked`.

## Fetch on Deno

```ts
import { verifyAiBot } from "npm:@victor-studios/verify-ai-bot/fetch";
Deno.serve((request, { remoteAddr }) => {
  const verify = verifyAiBot({ getIp: () => remoteAddr.hostname, onSpoofed: "block" });
  return new Response(null, { status: verify(request).blocked ? 403 : 200 });
});
```

## Data and license

Crawler verification uses data from @victor-studios/ai-crawlers. Update that dependency to refresh the bundled crawler IP snapshots.

MIT © Victor Studios
