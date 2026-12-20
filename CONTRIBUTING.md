# Contributing

Thanks for helping. This is a security library, so changes to how the client IP is read or how a claim is checked need a test showing that a forged request still fails.

## Setup

```sh
npm ci
npm run lint
npm run typecheck
npm test        # builds dist, then tests the built package
```

Node.js 20 or later.

## Rules for changes

- One focused change per pull request, with tests.
- Fail closed. When a check cannot decide, the answer is `unverifiable`, never `verified`. When a check the operator supports fails, the answer is `spoofed`.
- Never read forwarding headers unless the user turned on `trustProxy`.
- Code that the `fetch` and `next` entry points import must not use `node:` modules or DNS, so it keeps working on edge runtimes. A test checks this.
- Add a line under "Unreleased" in `CHANGELOG.md`.

## Crawler data

The crawler list, IP ranges and DNS domains live in [ai-crawlers](https://github.com/victor-studios/ai-crawlers). Changes to them go there, with a link to the operator's own documentation. This repository does not keep its own copy of any crawler data.

## How pull requests are merged

Your commits are merged as your own commits, with your name on them. Maintainers do not squash contributions into bot or maintainer commits. If a change needs fixing, we ask you, or we add a separate commit on top of yours.

## Security issues

If you find a way to get a forged request verified, **do not open a public issue**. Follow [SECURITY.md](SECURITY.md).

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
