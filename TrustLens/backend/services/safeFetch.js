import dns from 'node:dns/promises';
import net from 'node:net';
import { ApiError } from '../middleware/errorHandler.js';

const ALLOWED_PORTS = ['', '80', '443', '8080', '8443'];
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 8000;

// Returns true for IP addresses that point to private, local or reserved networks.
export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // multicast and reserved
    );
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower.startsWith('::ffff:')) return isPrivateIp(lower.replace('::ffff:', ''));
    return (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    );
  }
  return true;
}

// SSRF protection: only allow public http(s) hosts on common web ports.
export async function assertPublicUrl(url) {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ApiError(400, 'Only http and https URLs can be fetched.');
  }
  if (!ALLOWED_PORTS.includes(url.port)) {
    throw new ApiError(400, `Port ${url.port} is not allowed for safety reasons.`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new ApiError(400, 'Local and internal addresses cannot be fetched.');
  }
  let addresses;
  if (net.isIP(host)) {
    addresses = [host];
  } else {
    try {
      const records = await dns.lookup(host, { all: true });
      addresses = records.map((r) => r.address);
    } catch {
      throw new ApiError(422, `Could not find the domain "${host}". Check the spelling.`);
    }
  }
  if (addresses.length === 0 || addresses.some(isPrivateIp)) {
    throw new ApiError(400, 'This address points to a private or internal network and cannot be fetched.');
  }
}

async function readLimited(response, maxBytes) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      chunks.push(value.slice(0, value.length - (total - maxBytes)));
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

/**
 * Fetch a public URL safely:
 *  - every redirect hop is re-validated (prevents redirecting to internal addresses)
 *  - request times out after 8 seconds
 *  - response body is size limited
 */
export async function safeFetch(inputUrl, { maxBytes = 2 * 1024 * 1024, readBody = true } = {}) {
  let current = new URL(inputUrl);
  const redirects = [];

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TrustLensBot/1.0; +educational project)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      const code = err.cause?.code || err.name;
      const error = new ApiError(422, describeFetchError(code));
      error.code = code;
      throw error;
    }

    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      clearTimeout(timer);
      const next = new URL(response.headers.get('location'), current);
      redirects.push({ from: current.href, to: next.href, status: response.status });
      current = next;
      continue;
    }

    try {
      const body = readBody ? await readLimited(response, maxBytes) : '';
      return {
        finalUrl: current.href,
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body,
        redirects,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ApiError(422, 'Too many redirects.');
}

export function describeFetchError(code) {
  const messages = {
    AbortError: 'The website took too long to respond.',
    ENOTFOUND: 'The domain could not be found.',
    ECONNREFUSED: 'The website refused the connection.',
    ECONNRESET: 'The connection was reset by the website.',
    CERT_HAS_EXPIRED: 'The website SSL certificate has expired.',
    DEPTH_ZERO_SELF_SIGNED_CERT: 'The website uses a self-signed SSL certificate.',
    SELF_SIGNED_CERT_IN_CHAIN: 'The website SSL certificate chain is not trusted.',
    ERR_TLS_CERT_ALTNAME_INVALID: 'The SSL certificate does not match this domain.',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The SSL certificate could not be verified.',
  };
  return messages[code] || `Could not connect to the website (${code || 'unknown error'}).`;
}

export const TLS_ERROR_CODES = [
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_NOT_YET_VALID',
  'ERR_SSL_WRONG_VERSION_NUMBER',
];
