import { checkOptions, clientIp, shouldBlock, type WebAdapterOptions } from "./adapter.js";
import { type VerificationResult, verifyByIpRange } from "./ip-range.js";

export interface FetchVerification extends VerificationResult {
  /** Whether the caller should return a 403 under the configured policy. */
  blocked: boolean;
}

export function verifyAiBot<RequestType extends Request = Request>(
  options: WebAdapterOptions<RequestType> = {},
): (request: RequestType) => FetchVerification {
  checkOptions(options);
  return (request) => {
    const userAgent = request.headers.get("user-agent");
    const result = verifyByIpRange({
      userAgent,
      ip: clientIp(options.trustProxy, (name) => request.headers.get(name), () => options.getIp?.(request)),
    });
    return { ...result, blocked: shouldBlock(result, options, new URL(request.url).pathname, userAgent) };
  };
}
