# /vault static files

Drop actual PDFs here — this whole folder is served as-is at `/vault/...`
by Vite (anything in `public/` is copied verbatim into the build output).

```
public/vault/
  papers/<subject-slug>/<file>.pdf        e.g. papers/geography/2023-july-en.pdf
  study-assets/<subject-slug>/<file>.pdf  e.g. study-assets/geography/formula-sheet.pdf
  study-assets/general/<file>.pdf         cross-subject assets not tied to one subject
```

Then reference the same path as `sourceUrl` in the matching
`src/data/vault/vault-<subject-slug>.json` entry, e.g.:

```json
"sourceUrl": "/vault/papers/geography/2023-july-en.pdf"
```

Official textbook links (eBalbharati) and open-resource links (DIKSHA/NROER)
should stay as external URLs in `sourceUrl` instead — don't put those PDFs
here, the Vault only mirrors content Sunny is allowed to host directly
(past papers already reproduced/OCR'd, and Sunny's own study assets).

The protected shelf (`super-secret-stuffs-inside`) is NOT served from this folder.
Its PDFs live in `artifacts/crossnotes/protected/secret/` as encrypted `.pdf.enc` files, outside `public/`, and are
delivered only by `api/vault-file.mjs` (Firebase sign-in + server-checked PIN, per-user
watermark, opaque ids). Entries use `"sourceUrl": "secure:<id>"`; to add a file, put the PDF
encrypt it with `VAULT_KEY=<key> node scripts/vault-encrypt.mjs <id> <file.pdf>` (writes
`protected/secret/<id>.pdf.enc`; never commit the plain PDF), add the id to `FILE_IDS` in
`api/vault-file.mjs`, and add the entry to `vault-super-secret-stuffs-inside.json`.
Required Vercel env vars: `VAULT_PIN`, `VAULT_KEY` (64 hex chars).
Optional: `VAULT_ALLOWED_EMAILS` (comma-separated), `VAULT_ALLOWED_ORIGIN`.
Files are ciphertext at rest, so a public repo does not expose new uploads. Older plaintext
copies remain in git history until it is purged.

Two placeholder entries in `vault-geography.json` and `vault-general.json`
point at files that don't exist yet in this folder — drop the real PDFs in
with matching filenames (or edit the JSON to point wherever you actually
upload them) and the links will start working.
