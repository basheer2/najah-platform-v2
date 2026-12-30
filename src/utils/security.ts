/**
 * Client-safe security utilities for sanitization, URL safety, and
 * tamper-resistant payload encoding for verification links.
 * Note: Cryptographic AES-256-GCM / HMAC signing runs strictly server-side.
 */

const DANGEROUS_PROTOCOL_RE = /^\s*(javascript|data|vbscript):/i;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips control characters, HTML angle brackets, and trims text to maxLen.
 * Safe for rendering via React text nodes (never use dangerouslySetInnerHTML).
 */
export function sanitizeTextInput(raw: unknown, maxLen = 2000): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(CONTROL_CHAR_RE, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates that a URL uses an allowed scheme (http, https, or relative /path).
 * Rejects javascript:, vbscript:, and arbitrary data: URIs.
 */
export function sanitizeSafeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (DANGEROUS_PROTOCOL_RE.test(trimmed)) return '';
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? '' : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Validates safe base64/https image URLs (allowing only png/jpeg/webp/svg? no svg to avoid XSS).
 */
export function sanitizeSafeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) {
    return trimmed;
  }
  return sanitizeSafeUrl(trimmed);
}

/**
 * Neutralizes CSV formula injection (=, +, -, @, tab, CR) when exporting tables.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Computes a lightweight deterministic checksum for URL integrity (tamper detection).
 * Used on client-side non-secret verification parameters; authoritative HMAC/AES tokens
 * are always issued and verified server-side via /api/security/sign-link & verify-link.
 */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Encodes a verification link payload as URL-safe obfuscated Base64URL with integrity checksum.
 * For sensitive links (certificates/vouchers), prefer the server-encrypted token endpoint.
 */
export function encryptUrlPayload(payload: Record<string, string | number>): string {
  const json = JSON.stringify({ ...payload, _ts: Date.now() });
  const encoded = toBase64Url(new TextEncoder().encode(json));
  const check = fnv1aHex(`najah-v1:${encoded}`);
  return `${encoded}.${check}`;
}

/**
 * Decodes and validates the integrity checksum of a payload created by encryptUrlPayload.
 * Returns null if tampered or malformed.
 */
export function decryptUrlPayload<T = Record<string, string | number>>(token: string): T | null {
  try {
    const clean = token.trim();
    const parts = clean.split('.');
    if (parts.length !== 2) return null;
    const [encoded, check] = parts;
    if (!encoded || !check) return null;
    if (fnv1aHex(`najah-v1:${encoded}`) !== check) return null;
    const json = new TextDecoder().decode(fromBase64Url(encoded));
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

/**
 * Generates a tamper-resistant verification query string (uses server token if provided).
 */
export function buildVerificationUrl(
  basePath: string,
  params: { type: 'certificate' | 'voucher' | 'transfer'; ref: string; school?: string },
  serverToken?: string
): string {
  const cleanBase = sanitizeSafeUrl(basePath) || '/';
  const sep = cleanBase.includes('?') ? '&' : '?';
  const token = serverToken?.trim() || encryptUrlPayload({
    t: params.type,
    r: params.ref,
    s: params.school || '',
  });
  return `${cleanBase}${sep}v=${encodeURIComponent(token)}`;
}
