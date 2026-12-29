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

type Handler = (
  request: IncomingMessage,
  response: ServerResponse,
  address: URL,
) => void | Promise<void>;

/** The browser asks if it may send a file to another address. */
const allowBrowser: Handler = (_request, response) => {
  response.writeHead(204, CORS).end();
};

/** The API looks at what arrived, before it accepts the photo. */
const describeFile: Handler = (_request, response, { pathname }) => {
  const file = files.get(pathname);
  const headers = file && { 'content-type': file.contentType, 'content-length': file.body.length };
  response.writeHead(file ? 200 : 404, headers).end();
};

const sendFile: Handler = (_request, response, { pathname }) => {
  const file = files.get(pathname);
  const headers = { ...CORS, ...(file && { 'content-type': file.contentType }) };
  response.writeHead(file ? 200 : 404, headers).end(file?.body);
};

const keepFile: Handler = async (request, response, { pathname }) => {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  const contentType = request.headers['content-type'] ?? '';
  files.set(pathname, { body: Buffer.concat(parts), contentType });
  response.writeHead(200, CORS).end();
};

/** The phone has only a signed address, and must never show its session to another company. */
const fromPhone =
  (handler: Handler): Handler =>
  (request, response, address) => {
    const isSigned = address.searchParams.has('X-Amz-Signature');
    if (isSigned && request.headers.authorization === undefined) {
      return handler(request, response, address);
    }
    response.writeHead(403, CORS).end();
  };

const HANDLERS = new Map<string | undefined, Handler>([
  ['OPTIONS', allowBrowser],
  ['HEAD', describeFile],
  ['GET', fromPhone(sendFile)],
  ['PUT', fromPhone(keepFile)],
]);

const notAllowed: Handler = (_request, response) => {
  response.writeHead(405, CORS).end();
};

createServer((request, response) => {
  const address = new URL(request.url ?? '/', 'http://storage');
  const handler = HANDLERS.get(request.method) ?? notAllowed;
  // A test that ends in the middle of an upload must not stop the storage of the others.
  Promise.resolve(handler(request, response, address)).catch(() => response.destroy());
}).listen(Number(process.env.PORT), '127.0.0.1');
