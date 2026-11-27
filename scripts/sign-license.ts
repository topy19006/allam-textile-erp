/**
 * PRIVATE LICENSE SIGNING TOOL — NEVER SHIPPED IN THE PACKAGED APPLICATION.
 *
 * Usage:
 *   1. Generate keypair:
 *      npx tsx scripts/sign-license.ts --keygen --out-dir ./keys
 *   2. Sign a license for a customer machine:
 *      npx tsx scripts/sign-license.ts --private-key ./keys/private.pem --customer "مصنع النور" --fp "ALLAM-XXXX-XXXX-XXXX-XXXX" --days 365 --out ./license.lic
 */
import { generateKeyPairSync, sign } from 'crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import { canonicalLicensePayload, type LicensePayload, type SignedLicenseFile } from '../src/main/services/license'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  if (idx === -1) return undefined
  return process.argv[idx + 1]
}

if (process.argv.includes('--keygen')) {
  const outDir = resolve(getArg('--out-dir') ?? './keys')
  mkdirSync(outDir, { recursive: true })
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  })
  writeFileSync(resolve(outDir, 'public.pem'), publicKey, 'utf8')
  writeFileSync(resolve(outDir, 'private.pem'), privateKey, 'utf8')
  console.log(`Generated Ed25519 keypair in ${outDir}`)
  console.log('Embed public.pem in src/main/services/license.ts. Keep private.pem offline!')
  process.exit(0)
}

const privateKeyPath = getArg('--private-key')
const customerName = getArg('--customer')
const machineFingerprint = getArg('--fp')
const days = Number(getArg('--days') ?? '365')
const graceDays = Number(getArg('--grace') ?? '7')
const outPath = resolve(getArg('--out') ?? './license.lic')

if (!privateKeyPath || !customerName || !machineFingerprint) {
  console.error('Missing required args: --private-key, --customer, --fp')
  process.exit(1)
}

const privateKeyPem = readFileSync(resolve(privateKeyPath), 'utf8')
const now = new Date()
const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)

const payload: LicensePayload = {
  customerName,
  machineFingerprint,
  issuedAt: now.toISOString().slice(0, 10),
  expiresAt: expires.toISOString().slice(0, 10),
  graceDays,
  edition: 'standard'
}

const canonical = canonicalLicensePayload(payload)
const signatureBase64 = sign(null, Buffer.from(canonical, 'utf8'), privateKeyPem).toString('base64')
const signed: SignedLicenseFile = { payload, signatureBase64 }

writeFileSync(outPath, JSON.stringify(signed, null, 2), 'utf8')
console.log(`Signed license written to ${outPath}`)
