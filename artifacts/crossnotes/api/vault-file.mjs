import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

// Protected vault delivery.
//
// - POST only, so a file can never be opened from a plain link or an <a href>.
// - Requires a valid Firebase ID token (verified locally against Google's public keys).
// - Requires the vault PIN, checked here on the server (env VAULT_PIN). Fails closed if unset.
// - Files live in /protected/secret as AES-256-GCM ciphertext (key in env VAULT_KEY), outside public/,
//   and are addressed by opaque id only.
// - Every response is stamped per user so a leaked copy can be traced.
// - Bytes are delivered in parts below the 4.5 MB Vercel response limit.

const PART_SIZE = 4_000_000;
const DEFAULT_PROJECT_ID = 'crossnotes-6767';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const WINDOW_MS = 10 * 60 * 1000;
const MAX_STARTS_PER_WINDOW = 24;
const MAX_PARTS_PER_WINDOW = 240;
const MAX_PIN_FAILURES = 5;
const SESSION_MS = 10 * 60 * 1000;
const STAMP_CACHE_TTL_MS = 3 * 60 * 1000;
const STAMP_CACHE_MAX = 3;

const FILE_IDS = new Set([
  'secret-english-2026',
  'secret-geography-2026',
  'secret-history-2026',
  'secret-marathi-2026',
  'secret-maths-1-2026',
  'secret-maths-2-2026',
  'secret-science-1-2026',
  'secret-science-2-2026',
  'secret-english-writing-skills',
]);

const hits = new Map();
const pinFailures = new Map();
const stampCache = new Map();
let jwksCache = { keys: null, fetchedAt: 0 };

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function clientIp(request) {
  const forwarded = text(request.headers['x-forwarded-for']);
  return forwarded ? forwarded.split(',')[0].trim() : text(request.headers['x-real-ip']) || 'unknown';
}

function sameOrigin(request) {
  const configured = text(process.env.VAULT_ALLOWED_ORIGIN) || text(process.env.ALERT_ALLOWED_ORIGIN);
  const origin = text(request.headers.origin);
  if (configured) return origin === configured;
  const host = text(request.headers['x-forwarded-host']) || text(request.headers.host);
  if (!host || !origin) return false;
  return origin === `https://${host}` || (host.startsWith('localhost') && origin === `http://${host}`);
}

function bump(map, key, limit) {
  const now = Date.now();
  const entry = map.get(key);
  const active = entry && now - entry.startedAt < WINDOW_MS;
  const count = active ? entry.count : 0;
  if (count >= limit) return false;
  map.set(key, { startedAt: active ? entry.startedAt : now, count: count + 1 });
  return true;
}

function b64urlToBuffer(value) {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

async function loadJwks() {
  const now = Date.now();
  if (jwksCache.keys && now - jwksCache.fetchedAt < 60 * 60 * 1000) return jwksCache.keys;
  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error(`JWKS fetch failed (${response.status}).`);
  const body = await response.json();
  jwksCache = { keys: body.keys || [], fetchedAt: now };
  return jwksCache.keys;
}

async function verifyIdToken(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header;
  let payload;
  try {
    header = JSON.parse(b64urlToBuffer(parts[0]).toString('utf8'));
    payload = JSON.parse(b64urlToBuffer(parts[1]).toString('utf8'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const projectId = text(process.env.FIREBASE_PROJECT_ID) || DEFAULT_PROJECT_ID;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;

  const keys = await loadJwks();
  const jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) return null;
  const valid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    crypto.createPublicKey({ key: jwk, format: 'jwk' }),
    b64urlToBuffer(parts[2]),
  );
  return valid ? payload : null;
}

function pinMatches(candidate) {
  const expected = text(process.env.VAULT_PIN);
  if (!expected) return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// A short-lived session token, so the PIN is asked once per 10 minutes. It is bound to the
// user id and signed with a key derived from VAULT_KEY; it is useless for any other user.
function sessionSignature(uid, exp) {
  const secret = crypto.createHmac('sha256', Buffer.from(text(process.env.VAULT_KEY), 'hex')).update('vault-session-v1').digest();
  return crypto.createHmac('sha256', secret).update(`${uid}.${exp}`).digest('base64url');
}

function signSession(uid, exp) {
  return `${exp}.${sessionSignature(uid, exp)}`;
}

function validSession(token, uid) {
  const [expText, signature] = token.split('.');
  const exp = Number(expText);
  if (!signature || !Number.isFinite(exp) || exp <= Date.now()) return false;
  const expected = Buffer.from(sessionSignature(uid, exp));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function allowedUser(claims) {
  const list = text(process.env.VAULT_ALLOWED_EMAILS)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return true;
  return typeof claims.email === 'string' && claims.email_verified === true && list.includes(claims.email.toLowerCase());
}

// Files at rest are AES-256-GCM ciphertext: "CNV1" | iv(12) | tag(16) | data. The id is the AAD.
function decryptFile(blob, id) {
  const key = Buffer.from(text(process.env.VAULT_KEY), 'hex');
  if (blob.subarray(0, 4).toString() !== 'CNV1') throw new Error('Unknown vault file format.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(4, 16));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(blob.subarray(16, 32));
  return Buffer.concat([decipher.update(blob.subarray(32)), decipher.final()]);
}

function ascii(value) {
  return String(value).replace(/[^\x20-\x7E]/g, '?').slice(0, 60);
}

const pendingStamps = new Map();

function stampedPdf(claims, id) {
  const day = new Date().toISOString().slice(0, 10);
  const cacheKey = `${claims.sub}:${id}:${day}`;
  const cached = stampCache.get(cacheKey);
  if (cached && Date.now() - cached.at < STAMP_CACHE_TTL_MS) return Promise.resolve(cached);
  if (pendingStamps.has(cacheKey)) return pendingStamps.get(cacheKey);
  const job = buildStamped(claims, id, day, cacheKey).finally(() => pendingStamps.delete(cacheKey));
  pendingStamps.set(cacheKey, job);
  return job;
}

async function buildStamped(claims, id, day, cacheKey) {
  const file = path.join(import.meta.dirname, '..', 'protected', 'secret', `${id}.pdf.enc`);
  const source = decryptFile(await fs.readFile(file), id);
  const doc = await PDFDocument.load(source, { ignoreEncryption: true, updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const who = ascii(claims.email || claims.name || 'learner');
  const tag = `${who} | ${claims.sub.slice(0, 6)} | ${day}`;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(14, Math.min(width, height) * 0.032);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        page.drawText(tag, {
          x: width * (0.04 + col * 0.46),
          y: height * (0.12 + row * 0.24),
          size,
          font,
          color: rgb(0.45, 0.45, 0.45),
          opacity: 0.16,
          rotate: degrees(32),
        });
      }
    }
    page.drawText(`Licensed to ${tag}. Do not share.`, {
      x: 14,
      y: 8,
      size: 7,
      font,
      color: rgb(0.35, 0.35, 0.35),
      opacity: 0.7,
    });
  }

  const bytes = Buffer.from(await doc.save({ useObjectStreams: false }));
  const entry = { bytes, etag: crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16), at: Date.now() };
  stampCache.set(cacheKey, entry);
  while (stampCache.size > STAMP_CACHE_MAX) stampCache.delete(stampCache.keys().next().value);
  return entry;
}

function fail(response, status, error) {
  response.setHeader('Cache-Control', 'no-store');
  response.status(status).json({ error });
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return fail(response, 405, 'Method not allowed.');
  }
  if (!sameOrigin(request)) return fail(response, 403, 'This request origin is not allowed.');
  if (!text(process.env.VAULT_PIN) || !/^[0-9a-f]{64}$/i.test(text(process.env.VAULT_KEY))) {
    console.error('VAULT_PIN or VAULT_KEY is not configured; refusing vault requests.');
    return fail(response, 503, 'The vault is temporarily unavailable.');
  }

  const auth = text(request.headers.authorization);
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  let claims = null;
  try {
    claims = token ? await verifyIdToken(token) : null;
  } catch (error) {
    console.error('Vault token verification error.', error);
    return fail(response, 503, 'Sign-in could not be verified right now.');
  }
  if (!claims) return fail(response, 401, 'Please sign in to open this file.');
  if (!allowedUser(claims)) return fail(response, 403, 'This account does not have vault access.');

  const failKey = `${claims.sub}:${clientIp(request)}`;
  const failures = pinFailures.get(failKey);
  if (failures && Date.now() - failures.startedAt < WINDOW_MS && failures.count >= MAX_PIN_FAILURES) {
    return fail(response, 429, 'Too many wrong PIN attempts. Try again later.');
  }

  const body = request.body || {};
  const checkOnly = body.check === true;
  const id = text(body.id);
  const part = Number.isInteger(body.part) ? body.part : 0;
  if (!checkOnly && (!FILE_IDS.has(id) || part < 0)) {
    return fail(response, 404, 'File not found.');
  }

  const sessionToken = text(request.headers['x-vault-session']);
  const pinHeader = text(request.headers['x-vault-pin']);
  if (!(sessionToken && validSession(sessionToken, claims.sub))) {
    if (!pinHeader) return fail(response, 403, 'Your vault session expired. Enter the PIN again.');
    if (!pinMatches(pinHeader)) {
      bump(pinFailures, failKey, MAX_PIN_FAILURES + 1);
      return fail(response, 403, 'That PIN did not match.');
    }
    pinFailures.delete(failKey);
  }
  if (checkOnly) {
    const expiresAt = Date.now() + SESSION_MS;
    response.status(200).json({ session: signSession(claims.sub, expiresAt), expiresAt });
    return;
  }

  if (!bump(hits, `parts:${claims.sub}`, MAX_PARTS_PER_WINDOW)) return fail(response, 429, 'Too many requests. Please slow down.');
  if (part === 0 && !bump(hits, `starts:${claims.sub}`, MAX_STARTS_PER_WINDOW)) {
    return fail(response, 429, 'Too many files opened. Please try again shortly.');
  }

  try {
    const { bytes, etag } = await stampedPdf(claims, id);
    const totalParts = Math.ceil(bytes.length / PART_SIZE);
    if (part >= totalParts) return fail(response, 404, 'File part not found.');
    if (part === 0) console.log(`vault open id=${id} uid=${claims.sub}`);

    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader('X-Vault-Parts', String(totalParts));
    response.setHeader('X-Vault-Etag', etag);
    response.status(200).send(bytes.subarray(part * PART_SIZE, (part + 1) * PART_SIZE));
  } catch (error) {
    console.error('Vault file delivery failed.', error);
    return fail(response, 500, 'The file could not be prepared.');
  }
}
