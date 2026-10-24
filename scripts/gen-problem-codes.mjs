// api/problems.json (backend hata kataloğu) → src/lib/api/generated/problem-codes.ts
// Hata çevirileri bu listeden türetilir: `errors.<code>` anahtarı varsa o, yoksa durum koduna göre genel mesaj.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const problems = JSON.parse(readFileSync(join(root, 'api/problems.json'), 'utf8'));
const entries = problems
  .map(({ code, status, title }) => ({ code, status, title }))
  .sort((a, b) => a.code.localeCompare(b.code));

const out = join(root, 'src/lib/api/generated/problem-codes.ts');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  `// Üretildi: scripts/gen-problem-codes.mjs (kaynak: api/problems.json). Elle düzenleme.
export const problemCatalog = ${JSON.stringify(entries, null, 2)} as const;

export type ProblemCode = (typeof problemCatalog)[number]['code'];

export const problemCodes: ReadonlySet<string> = new Set(problemCatalog.map((p) => p.code));
`,
);
console.log(`problem-codes.ts: ${entries.length} kod`);
