import { type Crawler, crawlers, type Purpose, robotsTokens } from "@victor-studios/ai-crawlers";

export type { Purpose } from "@victor-studios/ai-crawlers";

const purposes: ReadonlySet<string> = new Set(crawlers.flatMap((crawler) => crawler.purposes));

/** Throws on a purpose the dataset does not use, so a typo cannot silently block nothing. */
export function checkPurposes(blockPurposes: readonly Purpose[] | undefined): void {
  if (blockPurposes === undefined) return;
  if (!Array.isArray(blockPurposes)) throw new TypeError("blockPurposes must be an array of purposes");
  for (const purpose of blockPurposes) {
    if (!purposes.has(purpose)) {
      throw new TypeError(`Unknown purpose ${String(purpose)}. Use ${[...purposes].join(", ")}`);
    }
  }
}

/**
 * True when every documented purpose of the crawler is on the list. A crawler that also does
 * something you allow, such as Applebot (search and training), is not blocked. "other" is a vague
 * extra, so it only counts when the operator documents nothing else: Amazonbot (training and
 * other) is a training crawler.
 */
export function isPurposeBlocked(crawler: Crawler, blockPurposes: readonly Purpose[] | undefined): boolean {
  if (!blockPurposes?.length) return false;
  const specific = crawler.purposes.filter((purpose) => purpose !== "other");
  return (specific.length ? specific : crawler.purposes).every((purpose) => blockPurposes.includes(purpose));
}

/**
 * The robots.txt group that asks the same crawlers to stay away. Includes tokens that exist only
 * in robots.txt, such as Google-Extended. Returns an empty string when nothing is blocked.
 */
export function robotsTxt(blockPurposes: readonly Purpose[]): string {
  checkPurposes(blockPurposes);
  const tokens = robotsTokens(crawlers.filter((crawler) => isPurposeBlocked(crawler, blockPurposes)));
  if (!tokens.length) return "";
  return `${tokens.map((token) => `User-agent: ${token}`).join("\n")}\nDisallow: /\n`;
}
