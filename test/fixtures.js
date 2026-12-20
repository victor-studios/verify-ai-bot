import { getCrawler, ipRanges } from "@victor-studios/ai-crawlers";

export function crawlerFixture(id) {
  const crawler = getCrawler(id);
  const { snapshot } = crawler.verification.ipRanges[0];
  const { ipv4, ipv6 } = ipRanges[snapshot];
  return {
    userAgent: crawler.userAgent.examples[0] ?? crawler.userAgent.tokens[0],
    ipv4: ipv4[0]?.split("/")[0],
    ipv6: ipv6[0]?.split("/")[0],
  };
}

export const gptBot = crawlerFixture("gptbot");
export const unrelatedIp = "1.2.3.4";
