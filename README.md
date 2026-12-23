# verify-ai-bot

[![CI](https://github.com/victor-studios/verify-ai-bot/actions/workflows/ci.yml/badge.svg)](https://github.com/victor-studios/verify-ai-bot/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@victor-studios/verify-ai-bot)](https://www.npmjs.com/package/@victor-studios/verify-ai-bot)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/victor-studios/verify-ai-bot/badge)](https://scorecard.dev/viewer/?uri=github.com/victor-studios/verify-ai-bot)

Find out whether a request really came from the AI crawler named in its User-Agent. Anyone can send `User-Agent: GPTBot`; this library checks the client IP against the ranges the operator publishes, and can also run forward-confirmed reverse DNS in Node.js. It ships middleware for Express, Fastify, Hono, Next.js and plain fetch handlers.

The crawler list, IP range snapshots and DNS suffixes come from [@victor-studios/ai-crawlers](https://github.com/victor-studios/ai-crawlers), where every entry cites the operator's own documentation.

```ts
import { verifyRequest } from "@victor-studios/verify-ai-bot";

const { claimed, verdict, method } = await verifyRequest({
  userAgent: req.headers["user-agent"],
  ip: req.socket.remoteAddress,
});
// For "User-Agent: GPTBot" from an address outside OpenAI's list:
// claimed.id is "gptbot", verdict is "spoofed", method is "ip-range"
```

## Install

```sh
npm install @victor-studios/verify-ai-bot
```

ESM only, with TypeScript declarations. Node.js 20 or later. Install only the framework you use; the framework packages are optional peer dependencies.

## Verdicts

| Verdict | Meaning |
| --- | --- |
| `verified` | The IP is in a range the operator publishes, or passed forward-confirmed reverse DNS. |
| `spoofed` | The User-Agent names a crawler, and a check the operator supports failed. |
| `unverifiable` | No check could run: the operator publishes no IP list or DNS rule, the client IP is missing or invalid, or the operator publishes only a DNS rule and DNS is off or unavailable. |
| `not-a-bot` | The User-Agent names no crawler in the dataset. |

`claimed` is the crawler record from `@victor-studios/ai-crawlers`, or `null`. `method` is `"ip-range"`, `"reverse-dns"`, or `null` when no check ran.

The checks fail safe:

- A crawler whose operator publishes IP ranges, arriving from an IP outside them, is `spoofed`.
- If a User-Agent names more than one crawler, every claim is checked and any failed claim makes the request `spoofed`. Adding a second token for a crawler that cannot be verified does not hide a failed one.
- `unverifiable` is never treated as verified. Decide yourself what to do with it.

## Reverse DNS (Node.js only)

Pass `dns: true` to use reverse DNS when the IP range check did not verify a claim and the operator documents a reverse DNS domain (for example Googlebot, Applebot, YouBot or Kagibot). The check is forward-confirmed:

1. look up the PTR name of the client IP,
2. the name must end in one of the operator's documented domains,
3. look up that name's A (IPv4) or AAAA (IPv6) records, which must include the client IP.

A failed or timed-out lookup counts as a failed check, so the verdict is `spoofed`. Each DNS query gives up after 2 seconds and is tried at most twice. Results are not cached: if you enable DNS on busy routes, cache verdicts by IP yourself.

DNS needs `node:dns`. Outside Node.js (Cloudflare Workers, Vercel Edge, the browser) the package resolves to a build without DNS, and `dns: true` has no effect. The Next.js and Fetch adapters never use DNS.

## Client IP and trusted proxies

**Forwarding headers, including `X-Forwarded-For`, are ignored by default.** Express and Fastify use the socket's remote address, whatever their own proxy settings are. Hono, Next.js and the Fetch adapter take the address from `getIp`, which should read trusted runtime data, such as Hono's `getConnInfo` helper.

If your app runs behind a proxy, set `trustProxy`:

| `trustProxy` | Client IP used |
| --- | --- |
| `false` (default) | The connection's own address (Express, Fastify) or `getIp`. |
| `true` or `1` | The **last** `X-Forwarded-For` entry: the address your proxy saw. |
| A number `n` | The `n`th `X-Forwarded-For` entry from the right, for `n` proxies in a row that each append to the header. |
| A header name, such as `"cf-connecting-ip"` | That header, which must hold exactly one address. A list is rejected. |

Entries to the left of your own proxies are whatever the client sent. A client can put a real GPTBot address there, so they are never used. If the chain has fewer entries than `n`, or the header is missing or invalid, the result is `unverifiable`.

Only enable `trustProxy` if every request reaches the app through proxies you control, which overwrite or append to the chosen header. If clients can reach the app directly, they can set the header themselves.

## Blocking

Framework adapters default to `onSpoofed: "tag"`: they record the result and let the request through. With `onSpoofed: "block"` they answer `spoofed` requests with a 403. Verified and unverifiable requests are never blocked by this option. The Fetch adapter returns the decision as `blocked` for your handler to apply.

### Block by purpose

`blockPurposes` answers crawlers with a 403 by what the operator says they are for. This blocks AI training crawlers and keeps AI search and user-requested fetches:

```ts
app.use(verifyAiBot({ onSpoofed: "block", blockPurposes: ["training", "dataset"] }));
```

- The purposes are `training`, `search`, `user-fetch`, `agent`, `ads`, `dataset` and `other`. An unknown one throws.
- A crawler is blocked only when **all** its documented purposes are listed. Applebot does search and training, so the example lets it through; ask Apple not to train with the `Applebot-Extended` robots.txt token instead.
- `other` is ignored when the operator also documents a more specific purpose, so Amazonbot and meta-externalagent (training and other) count as training crawlers.
- It applies to any request that names the crawler, also next to other crawler names, whether or not it can be verified. It does not stop a scraper that hides its name.
- Blocked crawlers can still read `/robots.txt`. A crawler that gets an error there may treat the whole site as allowed ([RFC 9309, section 2.3.1.3](https://www.rfc-editor.org/rfc/rfc9309#section-2.3.1.3)).

`robotsTxt` writes the matching robots.txt group, including tokens that never appear in requests, such as `Google-Extended`:

```ts
import { robotsTxt } from "@victor-studios/verify-ai-bot";

robotsTxt(["training", "dataset"]);
// User-agent: GPTBot
// User-agent: ClaudeBot
// ...
// Disallow: /
```

## Express

```ts
import express from "express";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/express";

const app = express();
app.use(verifyAiBot({ onSpoofed: "block" }));
app.get("/", (req, res) => res.send(req.aiBot?.verdict));
app.listen(3000);
```

The result is on `req.aiBot`. The middleware also works with Connect. Add `dns: true` for reverse DNS.

## Fastify

```ts
import Fastify from "fastify";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/fastify";

const app = Fastify();
await app.register(verifyAiBot, { onSpoofed: "block" });
app.get("/", (req) => ({ verdict: req.aiBot?.verdict }));
```

Add `dns: true` for reverse DNS.

## Hono

```ts
import { Hono } from "hono";
import { verifyAiBot, type VerifyAiBotEnv } from "@victor-studios/verify-ai-bot/hono";

const app = new Hono<VerifyAiBotEnv>();
app.use(verifyAiBot({ trustProxy: "x-client-ip", onSpoofed: "block" }));
app.get("/", (c) => c.json(c.get("aiBot")));
```

Here `x-client-ip` is set by your own ingress. On Node.js you can add `dns: true`.

## Next.js middleware

```ts
// middleware.ts (proxy.ts in Next.js 16)
import type { NextRequest } from "next/server";
import { verifyAiBot } from "@victor-studios/verify-ai-bot/next";

const verify = verifyAiBot({ trustProxy: "x-client-ip" });
export function middleware(request: NextRequest) {
  return verify(request);
}
```

The adapter checks IP ranges only and sets `x-ai-bot-verdict` on the request passed to your routes, overwriting any value the client sent. Only trust that header on routes the middleware runs on. Use a client IP header your host sets and overwrites; check your host's documentation for its name.

## Fetch handlers

Cloudflare Workers:

```ts
import { verifyAiBot } from "@victor-studios/verify-ai-bot/fetch";

const verify = verifyAiBot({ trustProxy: "cf-connecting-ip", onSpoofed: "block" });
export default {
  fetch(request: Request) {
    return new Response(null, { status: verify(request).blocked ? 403 : 200 });
  },
};
```

Deno:

```ts
import { verifyAiBot } from "npm:@victor-studios/verify-ai-bot/fetch";

Deno.serve((request, info) => {
  const verify = verifyAiBot({ getIp: () => info.remoteAddr.hostname, onSpoofed: "block" });
  return new Response(null, { status: verify(request).blocked ? 403 : 200 });
});
```

The Fetch adapter checks IP ranges only and returns the full result plus `blocked`.

## Keeping the data current

The IP ranges are snapshots bundled in `@victor-studios/ai-crawlers`, which is refreshed when operators change their lists. Keep that dependency up to date (for example with Dependabot or Renovate) so new crawler addresses are not reported as `spoofed`.

## Related

[ai-crawlers](https://github.com/victor-studios/ai-crawlers) (the dataset this library reads, with the official source for every crawler); [ai-bot-report](https://github.com/victor-studios/ai-bot-report) (the same checks on your access logs); [next-indexing-kit](https://github.com/victor-studios/next-indexing-kit) (robots.txt and indexing rules for Next.js).

## Contributing

Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © Victor Studios
