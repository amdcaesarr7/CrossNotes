/**
 * Client for the protected vault route (api/vault-file.mjs).
 *
 * Protected entries use sourceUrl "secure:<id>". They never have a file URL:
 * bytes come from a POST that needs a Firebase sign-in and the vault PIN, and
 * are held in memory only (never written to Cache Storage or localStorage).
 */

export const SECURE_PREFIX = 'secure:';

export function isSecureSource(sourceUrl: string): boolean {
  return sourceUrl.startsWith(SECURE_PREFIX);
}

export function secureId(sourceUrl: string): string {
  return sourceUrl.slice(SECURE_PREFIX.length);
}

export class SecureVaultError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call(idToken: string, pin: string, body: Record<string, unknown>): Promise<Response> {
  const response = await fetch('/api/vault-file', {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'X-Vault-Pin': pin,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok && response.status !== 204) {
    let message = 'The vault could not be opened.';
    try {
      const data = await response.json();
      if (typeof data?.error === 'string') message = data.error;
    } catch {
      /* keep the generic message */
    }
    throw new SecureVaultError(response.status, message);
  }
  return response;
}

/** Resolves if the signed-in user and PIN are accepted by the server. */
export async function checkVaultAccess(idToken: string, pin: string): Promise<void> {
  await call(idToken, pin, { check: true });
}

async function fetchAllParts(idToken: string, pin: string, id: string, onProgress?: (done: number, total: number) => void): Promise<Uint8Array> {
  const first = await call(idToken, pin, { id, part: 0 });
  const total = Number(first.headers.get('X-Vault-Parts') || '1');
  const etag = first.headers.get('X-Vault-Etag') || '';
  const chunks: Uint8Array[] = new Array(total);
  chunks[0] = new Uint8Array(await first.arrayBuffer());
  let done = 1;
  onProgress?.(done, total);

  // The remaining parts download in parallel; the server prepares the file once.
  await Promise.all(
    Array.from({ length: Math.max(0, total - 1) }, async (_, index) => {
      const part = index + 1;
      const next = await call(idToken, pin, { id, part });
      if ((next.headers.get('X-Vault-Etag') || '') !== etag) throw new SecureVaultError(409, 'The file changed while loading.');
      chunks[part] = new Uint8Array(await next.arrayBuffer());
      done += 1;
      onProgress?.(done, total);
    }),
  );

  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/** Downloads a protected PDF into memory. Retries once if parts came from different stamps. */
export async function fetchSecurePdf(
  idToken: string,
  pin: string,
  id: string,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  try {
    return await fetchAllParts(idToken, pin, id, onProgress);
  } catch (error) {
    if (error instanceof SecureVaultError && error.status === 409) return fetchAllParts(idToken, pin, id, onProgress);
    throw error;
  }
}
