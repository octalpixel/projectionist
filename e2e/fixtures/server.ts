import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

const ROOT = import.meta.dirname;
const WORKSPACE = join(ROOT, '../..');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.m4s': 'video/iso.segment',
  '.mpd': 'application/dash+xml',
};
const VENDOR: Record<string, string> = {
  '/vendor/hls.js': 'node_modules/hls.js/dist/hls.js',
  '/vendor/hls.mjs': 'node_modules/hls.js/dist/hls.mjs',
  '/vendor/shaka-player.compiled.js': 'node_modules/shaka-player/dist/shaka-player.compiled.js',
  '/vendor/video.js': 'node_modules/video.js/dist/video.js',
  '/vendor/video-js.css': 'node_modules/video.js/dist/video-js.css',
};

export type FixtureServer = { port: number; close(): Promise<void> };

export async function startFixtureServer(): Promise<FixtureServer> {
  const server: Server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://fixture');
    const vendor = VENDOR[pathname];
    const folder = extname(pathname) === '.html' ? 'pages' : '.';
    const file = vendor ? join(WORKSPACE, vendor) : join(ROOT, folder, normalize(pathname));
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return void response.writeHead(404).end();

    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    response.writeHead(range ? 206 : 200, {
      'content-type': type,
      'accept-ranges': 'bytes',
      'content-length': end - start + 1,
      ...(range && { 'content-range': `bytes ${start}-${end}/${info.size}` }),
    });
    createReadStream(file, { start, end }).pipe(response);
  });
  await new Promise<void>((ready) => server.listen(0, ready));
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
