import type { IncomingMessage, ServerResponse } from "node:http";
import { blockedMessage, checkOptions, clientIp, type NodeAdapterOptions, shouldBlock } from "./adapter.js";
import { type VerificationResult, verifyRequest } from "./index.js";

declare module "http" {
  interface IncomingMessage {
    aiBot?: VerificationResult;
  }
}

/** Express and Connect shorten req.url inside a mounted app; originalUrl keeps the full path. */
function originalPath(req: IncomingMessage & { originalUrl?: string }): string {
  return req.originalUrl ?? req.url ?? "/";
}

export function verifyAiBot(options: NodeAdapterOptions = {}) {
  checkOptions(options);
  return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void => {
    void verifyRequest({
      userAgent: req.headers["user-agent"],
      ip: clientIp(options.trustProxy, (name) => req.headers[name], () => req.socket.remoteAddress),
      dns: options.dns,
    })
      .then((result) => {
        req.aiBot = result;
        if (shouldBlock(result, options, originalPath(req), req.headers["user-agent"])) {
          res.statusCode = 403;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(blockedMessage);
        } else {
          next();
        }
      })
      .catch(next);
  };
}
