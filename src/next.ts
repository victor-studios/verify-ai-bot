import { type NextRequest, NextResponse } from "next/server.js";
import { blockedMessage, type WebAdapterOptions } from "./adapter.js";
import { verifyAiBot as verifyFetch } from "./fetch.js";

export function verifyAiBot(options: WebAdapterOptions<NextRequest> = {}) {
  const verify = verifyFetch(options);
  return (request: NextRequest): Response => {
    const result = verify(request);
    if (result.blocked) return new Response(blockedMessage, { status: 403 });

    const headers = new Headers(request.headers);
    headers.set("x-ai-bot-verdict", result.verdict);
    return NextResponse.next({ request: { headers } });
  };
}
