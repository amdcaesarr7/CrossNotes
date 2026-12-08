// Encrypts protected vault PDFs with AES-256-GCM so the repo only ever holds ciphertext.
//
// Usage (from artifacts/crossnotes):
//   VAULT_KEY=<64 hex chars> node scripts/vault-encrypt.mjs <id> <path-to-plain.pdf>
//   -> writes protected/secret/<id>.pdf.enc
//
// Format: "CNV1" | iv (12) | tag (16) | ciphertext. The id is bound as AAD, so a file
// cannot be swapped for another id. The key lives only in the VAULT_KEY env var.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [id, source] = process.argv.slice(2);
const keyHex = process.env.VAULT_KEY || '';
if (!id || !source || !/^[0-9a-f]{64}$/i.test(keyHex)) {
  console.error('Usage: VAULT_KEY=<64 hex> node scripts/vault-encrypt.mjs <id> <plain.pdf>');
  process.exit(1);
}
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
cipher.setAAD(Buffer.from(id));
const body = Buffer.concat([cipher.update(fs.readFileSync(source)), cipher.final()]);
const out = Buffer.concat([Buffer.from('CNV1'), iv, cipher.getAuthTag(), body]);
const target = path.join(import.meta.dirname, '..', 'protected', 'secret', `${id}.pdf.enc`);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out);
console.log(`wrote ${target} (${out.length} bytes)`);
