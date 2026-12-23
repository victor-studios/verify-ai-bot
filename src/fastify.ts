import type { FastifyPluginAsync } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { blockedMessage, checkOptions, clientIp, type NodeAdapterOptions, shouldBlock } from "./adapter.js";
import { type VerificationResult, verifyRequest } from "./index.js";

declare module "fastify" {
  interface FastifyRequest {
    aiBot?: VerificationResult | null;
  }
}

const plugin: FastifyPluginAsync<NodeAdapterOptions> = async (app, options) => {
  checkOptions(options);
  app.decorateRequest("aiBot", null);
  app.addHook("onRequest", async (request, reply) => {
    const result = await verifyRequest({
      userAgent: request.headers["user-agent"],
      ip: clientIp(options.trustProxy, (name) => request.headers[name], () => request.raw.socket.remoteAddress),
      dns: options.dns,
    });
    request.aiBot = result;
    if (shouldBlock(result, options, request.originalUrl, request.headers["user-agent"])) {
      return reply.code(403).type("text/plain; charset=utf-8").send(blockedMessage);
    }
  });
};

export const verifyAiBot = fastifyPlugin(plugin, { fastify: "5.x", name: "verify-ai-bot" });
