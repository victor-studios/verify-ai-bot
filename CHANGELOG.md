# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.1] - 2026-12-23

### Fixed

- Installing next to Hono 4 works again. 0.2.0 listed only Hono 5 as a supported version by mistake.

## [0.2.0] - 2026-12-23

### Added

- `blockPurposes` in every adapter: answers crawlers with a 403 when all their documented purposes are listed. `/robots.txt` stays readable for them.
- `robotsTxt(purposes)`: writes the matching robots.txt group.

### Changed

- The 403 body is now "This crawler is not allowed".

## [0.1.0] - 2026-12-21

### Added

- `verifyRequest`: checks a claimed AI crawler against the operator's published IP ranges, with optional forward-confirmed reverse DNS in Node.js. Verdicts are `verified`, `spoofed`, `unverifiable` and `not-a-bot`.
- Adapters for Express (and Connect), Fastify, Hono, Next.js middleware and fetch handlers. They tag requests by default and can answer `spoofed` requests with a 403.
- `trustProxy`: off by default. `true` or a number of proxies reads `X-Forwarded-For` from the right; a header name reads a single-address header.
- Crawler data from `@victor-studios/ai-crawlers`.
