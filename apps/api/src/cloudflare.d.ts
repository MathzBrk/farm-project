// The little that worker.ts uses of the Workers runtime. The complete types of Cloudflare replace
// the global ones of Node, which the rest of the API uses.
declare module 'cloudflare:workers' {
  export const env: import('./worker').Bindings;
}

declare module 'cloudflare:node' {
  type Handler = { fetch: (request: Request, ...rest: unknown[]) => Promise<Response> };
  export function httpServerHandler(options: { port: number }): Handler;
}
