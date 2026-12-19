// Signs a Bring! page token like signToken in worker/bring.ts: `<payload>.<sig>`.
// payload = base64url(deflate-raw(JSON {t,l,s,g,i})); sig = first 16 bytes of HMAC-SHA256(key, payload), base64url.
// worker/bring.ts cannot be imported here (Node type stripping does not resolve its extensionless imports), so this mirrors it.
// worker/bring-sign.test.ts proves the tokens verify with verifyToken.
import { createHmac } from 'node:crypto'
import { deflateRawSync } from 'node:zlib'

export function signBringToken(key, { title, lines, servings, lang }) {
  const payload = deflateRawSync(Buffer.from(JSON.stringify({ t: title, l: lines, s: servings, g: lang, i: Date.now() }))).toString('base64url')
  const sig = createHmac('sha256', key).update(payload).digest().subarray(0, 16).toString('base64url')
  return `${payload}.${sig}`
}
