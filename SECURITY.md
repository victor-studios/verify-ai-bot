# Security Policy

## Supported versions

Only the latest released version of `@victor-studios/verify-ai-bot` receives security fixes.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: on this repository open **Security → Advisories → Report a vulnerability**. Include:

- what the problem is and what an attacker could do with it,
- a minimal reproduction (headers, options, code, or a failing test),
- the version you tested.

We aim to acknowledge a report within 3 working days and to tell you within 10 working days whether we accept it and how we plan to fix it. We will credit you in the release notes unless you ask us not to.

## What counts as a security issue here

- A request that does not come from a crawler's published addresses or DNS domain getting the verdict `verified`.
- A failed check that is reported as `unverifiable` or `not-a-bot` instead of `spoofed`, so `onSpoofed: "block"` lets it through.
- A client-controlled header being used as the client IP when `trustProxy` is off, or a client-written `X-Forwarded-For` entry being used when it is on.
- DNS lookups running when `dns` is off, or a way to make one request hold the server for much longer than the documented lookup limits.

Wrong IP ranges or DNS domains for a crawler are a problem in the data: report them to [ai-crawlers](https://github.com/victor-studios/ai-crawlers/security). Misconfiguring `trustProxy` behind a proxy that does not overwrite the header is documented behaviour, not a vulnerability.
