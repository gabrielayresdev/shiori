import { Logger } from '@nestjs/common';
import { type LookupAddress, type LookupOptions, lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch, type Headers, type Response } from 'undici';
import { InvalidUrlError, SourceUnreachableError } from './errors.js';

// The only way to fetch a URL that came from a user. It blocks private and
// internal addresses (checked when the socket connects, so DNS rebinding can't
// slip through), follows redirects by hand, and caps time and size.

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTML_TYPES = ['text/html', 'application/xhtml+xml'];

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

const logger = new Logger('SafeFetch');

const blockList = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blockList.addSubnet(network, prefix, 'ipv4');
}
// ::/96 (IPv4-compatible, includes :: and ::1), NAT64 and 6to4 embed IPv4
// addresses that could route to internal hosts, so they are blocked whole.
blockList.addSubnet('::', 96, 'ipv6');
blockList.addSubnet('64:ff9b::', 96, 'ipv6');
blockList.addSubnet('64:ff9b:1::', 48, 'ipv6');
blockList.addSubnet('2002::', 16, 'ipv6');
// IPv4-translated (SIIT), Teredo, deprecated site-local and discard-only.
blockList.addSubnet('::ffff:0:0:0', 96, 'ipv6');
blockList.addSubnet('2001::', 32, 'ipv6');
blockList.addSubnet('fec0::', 10, 'ipv6');
blockList.addSubnet('100::', 64, 'ipv6');
blockList.addSubnet('fc00::', 7, 'ipv6');
blockList.addSubnet('fe80::', 10, 'ipv6');
blockList.addSubnet('ff00::', 8, 'ipv6');

const mappedV4 = new BlockList();
mappedV4.addSubnet('::ffff:0:0', 96, 'ipv6');

// True when the address must not be contacted. IPv4-mapped IPv6 addresses are
// checked by their embedded IPv4; one that can't be parsed is blocked.
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blockList.check(address, 'ipv4');
  if (family !== 6) return true;
  if (mappedV4.check(address, 'ipv6')) {
    const v4 = embeddedIpv4(address);
    return v4 === null || blockList.check(v4, 'ipv4');
  }
  return blockList.check(address, 'ipv6');
}

// ::ffff:1.2.3.4 or ::ffff:102:304 → 1.2.3.4.
function embeddedIpv4(address: string): string | null {
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (dotted) return dotted[1];
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(address);
  if (!hex) return null;
  const high = parseInt(hex[1], 16);
  const low = parseInt(hex[2], 16);
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
}

class BlockedAddressError extends Error {}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

// Used by every socket the agent opens: resolves the name and refuses the
// connection if any resolved address is blocked.
function safeLookup(hostname: string, options: LookupOptions, callback: LookupCallback) {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    if (addresses.length === 0 || addresses.some(({ address }) => isBlockedAddress(address))) {
      return callback(new BlockedAddressError('blocked address'), []);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

const agent = new Agent({ connect: { lookup: safeLookup } });

export type SafeFetchOptions = {
  // Also accept application/json (for API-based fetchers).
  json?: boolean;
};

export type SafeFetchResult = {
  status: number;
  headers: Headers;
  // Decoded body for 2xx responses; empty otherwise.
  body: string;
  finalUrl: URL;
};

// Rejects anything but http(s) on the default port, and literal blocked IPs
// (the lookup hook is not called for IP literals).
function assertAllowedUrl(url: URL) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidUrlError('unsupported scheme');
  }
  if (url.port !== '') throw new InvalidUrlError('non-default port');
  if (url.username || url.password) throw new InvalidUrlError('credentials in url');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isBlockedAddress(host)) throw new InvalidUrlError('blocked address');
}

export async function safeFetch(
  input: URL,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const started = Date.now();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const accept = options.json ? 'application/json' : 'text/html,application/xhtml+xml';
  const allowedTypes = options.json ? [...HTML_TYPES, 'application/json'] : HTML_TYPES;

  let url = new URL(input);
  let res: Response | undefined;
  try {
    for (let hop = 0; ; hop++) {
      assertAllowedUrl(url);
      res = await fetch(url, {
        dispatcher: agent,
        redirect: 'manual',
        signal,
        headers: {
          'user-agent': USER_AGENT,
          accept,
          'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
      });
      const location = res.headers.get('location');
      if (!REDIRECT_STATUSES.has(res.status) || !location) break;
      await res.body?.cancel();
      if (hop >= MAX_REDIRECTS) throw new SourceUnreachableError('too many redirects');
      try {
        url = new URL(location, url);
      } catch {
        throw new SourceUnreachableError('invalid redirect location');
      }
    }

    let body = '';
    let bytes = 0;
    if (res.status >= 200 && res.status < 300) {
      const contentType = res.headers.get('content-type') ?? '';
      const mime = contentType.split(';')[0].trim().toLowerCase();
      if (!allowedTypes.includes(mime)) {
        await res.body?.cancel();
        throw new SourceUnreachableError(`unsupported content-type ${mime || 'none'}`);
      }
      const raw = await readLimited(res);
      bytes = raw.byteLength;
      body = decode(raw, contentType);
    } else {
      await res.body?.cancel();
    }

    logger.log(
      `${url.hostname} ${res.status} ${bytes}B ${Date.now() - started}ms` +
        (url.hostname !== input.hostname ? ` (from ${input.hostname})` : ''),
    );
    return { status: res.status, headers: res.headers, body, finalUrl: url };
  } catch (error) {
    if (error instanceof InvalidUrlError || error instanceof SourceUnreachableError) {
      logger.warn(`${url.hostname} rejected: ${error.message}`);
      throw error;
    }
    const cause = error instanceof Error ? error.cause : undefined;
    if (cause instanceof BlockedAddressError) {
      logger.warn(`${url.hostname} rejected: blocked address`);
      throw new InvalidUrlError('blocked address');
    }
    const name = error instanceof Error ? error.name : 'unknown';
    const code = (cause as NodeJS.ErrnoException | undefined)?.code;
    logger.warn(`${url.hostname} failed: ${name}${code ? ` ${code}` : ''}`);
    throw new SourceUnreachableError('fetch failed');
  }
}

async function readLimited(res: Response): Promise<Uint8Array> {
  const length = Number(res.headers.get('content-length'));
  if (Number.isFinite(length) && length > MAX_BYTES) {
    await res.body?.cancel();
    throw new SourceUnreachableError('response too large');
  }
  if (!res.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new SourceUnreachableError('response too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

// charset from content-type, else <meta charset>/http-equiv in the first 2 KB, else UTF-8.
function decode(raw: Uint8Array, contentType: string): string {
  const fromHeader = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1];
  const head = Buffer.from(raw.subarray(0, 2048)).toString('latin1');
  const fromMeta = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1];
  for (const label of [fromHeader, fromMeta]) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(raw);
    } catch {
      // Unknown label: try the next source.
    }
  }
  return new TextDecoder('utf-8').decode(raw);
}
