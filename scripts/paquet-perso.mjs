// Chiffre perso/export.json → public/d/<empreinte>.bin (AES-GCM 256). La clé reste dans perso/cle.txt.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { webcrypto as c } from 'node:crypto';
const racine = process.argv[2];
const b64u = (b) => Buffer.from(b).toString('base64url');
let cle = existsSync(`${racine}/perso/cle.txt`) ? readFileSync(`${racine}/perso/cle.txt`, 'utf8').trim() : b64u(c.getRandomValues(new Uint8Array(32)));
writeFileSync(`${racine}/perso/cle.txt`, cle, { mode: 0o600 });
const brut = Buffer.from(cle, 'base64url');
const empreinte = Buffer.from(await c.subtle.digest('SHA-256', brut)).toString('hex').slice(0, 20);
const k = await c.subtle.importKey('raw', brut, 'AES-GCM', false, ['encrypt']);
const iv = c.getRandomValues(new Uint8Array(12));
const clair = readFileSync(`${racine}/perso/export.json`);
const chiffre = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, k, clair));
mkdirSync(`${racine}/public/d`, { recursive: true });
for (const f of readdirSync(`${racine}/public/d`)) rmSync(`${racine}/public/d/${f}`);
writeFileSync(`${racine}/public/d/${empreinte}.bin`, Buffer.concat([iv, chiffre]));
console.log('paquet', empreinte, clair.length, 'octets');
