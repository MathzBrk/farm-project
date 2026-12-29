// A photo storage for the tests of the app of the family, in the place of Cloudflare R2. It keeps
// the files in memory. The API signs addresses for it as it does for R2.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

interface StoredFile {
  readonly body: Buffer;
  readonly contentType: string;
}

const files = new Map<string, StoredFile>();

/** What the rules of the bucket let the browser do from another address. */
const CORS = {
  'access-control-allow-origin': process.env.WEB_URL ?? '',
  'access-control-allow-methods': 'GET, PUT',
  'access-control-allow-headers': 'content-type',
};

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

/** The phone has only a signed address, and must never show its session to another company. */
function isFromPhone({ headers }: IncomingMessage, { searchParams }: URL): boolean {
  return searchParams.has('X-Amz-Signature') && headers.authorization === undefined;
}

/** The API looks at what arrived, before it accepts the photo. */
function describe(file: StoredFile | undefined, response: ServerResponse): void {
  const headers = file && { 'content-type': file.contentType, 'content-length': file.body.length };
  response.writeHead(file ? 200 : 404, headers).end();
}

function send(file: StoredFile | undefined, response: ServerResponse): void {
  const headers = { ...CORS, ...(file && { 'content-type': file.contentType }) };
  response.writeHead(file ? 200 : 404, headers).end(file?.body);
}

async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const address = new URL(request.url ?? '/', 'http://storage');
  const file = files.get(address.pathname);
  if (request.method === 'OPTIONS') {
    response.writeHead(204, CORS).end();
  } else if (address.pathname === '/') {
    // Playwright asks here if the server is ready.
    response.writeHead(200).end();
  } else if (request.method === 'HEAD') {
    describe(file, response);
  } else if (!isFromPhone(request, address)) {
    response.writeHead(403, CORS).end();
  } else if (request.method === 'PUT') {
    const contentType = request.headers['content-type'] ?? '';
    files.set(address.pathname, { body: await bodyOf(request), contentType });
    response.writeHead(200, CORS).end();
  } else {
    send(file, response);
  }
}

createServer((request, response) => void answer(request, response)).listen(
  Number(process.env.PORT),
  '127.0.0.1',
);
