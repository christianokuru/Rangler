// Dev helper: prints the current TOTP code for a base32 secret (used for local admin QA only).
import { createHmac } from 'node:crypto'

const secret = process.argv[2] ?? ''
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
let bits = ''
for (const ch of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0')
const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)))
const counter = Buffer.alloc(8)
counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
const h = createHmac('sha1', key).update(counter).digest()
const o = h[h.length - 1] & 15
console.log(String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0'))
