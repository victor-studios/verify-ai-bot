import type { Context, MiddlewareHandler } from "hono";
import { blockedMessage, checkOptions, clientIp, type NodeAdapterOptions, shouldBlock } from "./adapter.js";
import { type VerificationResult, verifyRequest } from "./index.js";

export interface VerifyAiBotEnv {
  Variables: { aiBot: VerificationResult };
}

export interface HonoOptions extends NodeAdapterOptions {
  getIp?: (context: Context<VerifyAiBotEnv>) => string | null | undefined;
}

export function verifyAiBot(options: HonoOptions = {}): MiddlewareHandler<VerifyAiBotEnv> {
  checkOptions(options);
  return async (context, next) => {
    const result = await verifyRequest({
      userAgent: context.req.header("user-agent"),
      ip: clientIp(options.trustProxy, (name) => context.req.header(name), () => options.getIp?.(context)),
      dns: options.dns,
    });
    context.set("aiBot", result);
    if (shouldBlock(result, options, context.req.path, context.req.header("user-agent"))) return context.text(blockedMessage, 403);
    await next();
  };
}
