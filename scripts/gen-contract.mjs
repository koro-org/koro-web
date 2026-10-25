// Backend sözleşmesinin Orval'ın okumadığı parçaları → src/lib/api/generated/ (elle düzenleme):
//   - api/problems.json (hata kataloğu)                       → problem-codes.ts
//   - NotificationDTO.link_path `x-koro-link-paths` (BE-122)    → link-paths.ts
//   - createUpload `x-koro-upload-rules` (BE-123)              → upload-rules.ts
// YAML ayrıştırıcısı Orval'ın kendi bağımlılığı (js-yaml): Orval'ı çözen yerden yüklenir, ayrı bağımlılık eklenmez.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'src/lib/api/generated');
const require = createRequire(import.meta.url);
const yaml = createRequire(require.resolve('orval/package.json'))('js-yaml');

function write(name, source, body) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, name),
    `// Üretildi: scripts/gen-contract.mjs (kaynak: ${source}). Elle düzenleme.\n${body}`,
  );
}

function required(value, what) {
  if (value === undefined || value === null) {
    throw new Error(`gen-contract: api/openapi.yaml içinde ${what} yok`);
  }
  return value;
}

// 1. Hata kodları: `errors.<code>` çevirisi varsa o, yoksa durum koduna göre genel mesaj.
const problems = JSON.parse(readFileSync(join(root, 'api/problems.json'), 'utf8'))
  .map(({ code, status, title }) => ({ code, status, title }))
  .sort((a, b) => a.code.localeCompare(b.code));
write(
  'problem-codes.ts',
  'api/problems.json',
  `export const problemCatalog = ${JSON.stringify(problems, null, 2)} as const;

export type ProblemCode = (typeof problemCatalog)[number]['code'];

export const problemCodes: ReadonlySet<string> = new Set(problemCatalog.map((p) => p.code));
`,
);

const spec = yaml.load(readFileSync(join(root, 'api/openapi.yaml'), 'utf8'));

// 2. Bildirim bağlantı kataloğu: Go'nun üretebileceği her `link_path` biçimi (eski biçimler dahil).
const linkPaths = required(
  spec.components?.schemas?.NotificationDTO?.properties?.link_path?.['x-koro-link-paths'],
  'NotificationDTO.link_path x-koro-link-paths',
).map(({ pattern, audience, legacy }) => ({ pattern, audience, legacy: legacy === true }));
write(
  'link-paths.ts',
  'api/openapi.yaml NotificationDTO.link_path x-koro-link-paths',
  `export const linkPathCatalog = ${JSON.stringify(linkPaths, null, 2)} as const;

export type LinkPathPattern = (typeof linkPathCatalog)[number]['pattern'];
export type LinkAudience = (typeof linkPathCatalog)[number]['audience'];
`,
);

// 3. Yükleme kuralları: amaç başına MIME izin listesi, boyut sınırı, org_id gereksinimi.
const uploadRules = required(
  spec.paths?.['/api/v1/files/uploads']?.post?.['x-koro-upload-rules'],
  'createUpload x-koro-upload-rules',
);
const sortedRules = Object.fromEntries(
  Object.keys(uploadRules)
    .sort()
    .map((purpose) => {
      const { mime_types, max_bytes, org_id } = uploadRules[purpose];
      return [purpose, { mime_types: [...mime_types].sort(), max_bytes, org_id }];
    }),
);
write(
  'upload-rules.ts',
  'api/openapi.yaml createUpload x-koro-upload-rules',
  `import type { CreateUploadInputBodyContentType, CreateUploadInputBodyPurpose } from './model';

export type UploadRule = {
  mime_types: readonly CreateUploadInputBodyContentType[];
  max_bytes: number;
  org_id: 'required' | 'optional' | 'none';
};

/** Go asıl denetimi yapar (içerik baytları, tarama); bu tablo yalnız istemci ön denetimidir. */
export const UPLOAD_RULES = ${JSON.stringify(sortedRules, null, 2)} as const satisfies Record<
  CreateUploadInputBodyPurpose,
  UploadRule
>;
`,
);

console.log(
  `gen-contract: ${problems.length} hata kodu, ${linkPaths.length} bağlantı biçimi, ${Object.keys(sortedRules).length} yükleme amacı`,
);
