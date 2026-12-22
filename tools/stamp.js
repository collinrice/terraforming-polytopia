// Writes a content hash into sw.js so installed copies notice a new release.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
export const files = (sw) => [...sw.match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
export function version(sw) { const h = createHash('sha256'); for (const f of files(sw)) h.update(f).update(readFileSync(new URL(f, root))); return h.digest('hex').slice(0, 10); }
if (process.argv[1]?.endsWith('stamp.js')) {
  const p = new URL('sw.js', root), sw = readFileSync(p, 'utf8'), v = version(sw);
  writeFileSync(p, sw.replace(/VERSION = '[^']*'/, `VERSION = '${v}'`)); console.log('stamped', v);
}
