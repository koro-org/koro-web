// Backend sözleşmesinin Orval'ın okumadığı parçaları → src/lib/api/generated/ (elle düzenleme):
//   - api/problems.json (hata kataloğu)                       → problem-codes.ts
//   - NotificationDTO.link_path `x-koro-link-paths` (BE-122)    → link-paths.ts
//   - createUpload `x-koro-upload-rules` (BE-123)              → upload-rules.ts
//   - sözleşme listeleri (BE-127): dışa aktarma taban sütunları `x-koro-export-base-fields`, dağıtım nedenleri
//     `x-koro-failure-reasons`, sosyal bağlantı sınırı/ad deseni (`maxProperties`, `propertyNames`) → contract-rules.ts
//   - panel kabuğunun zod'suz okuduğu sınırlar (WEB-218): sipariş satırları, sipariş anahtarı, denetim eylem adı
//     → contract-rules.ts (Orval bunları yalnız zod'u içe aktaran dosyalara yazar)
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

// 4. Sözleşme listeleri (BE-127): Orval'ın Zod'a taşımadığı uzantılar ve nesne kuralları.
const schemas = spec.components?.schemas ?? {};
const exportBaseFields = required(
  schemas.CreateExportInputBody?.properties?.fields?.items?.['x-koro-export-base-fields'],
  'CreateExportInputBody.fields x-koro-export-base-fields',
);
const failureReasons = required(
  schemas.DispatchDTO?.properties?.failure_reason?.['x-koro-failure-reasons'],
  'DispatchDTO.failure_reason x-koro-failure-reasons',
);
const socialLinks = required(
  schemas.UpdateClubInputBody?.properties?.social_links,
  'UpdateClubInputBody.social_links',
);
const socialRule = {
  max: required(socialLinks.maxProperties, 'UpdateClubInputBody.social_links maxProperties'),
  name_pattern: required(
    socialLinks.propertyNames?.pattern,
    'UpdateClubInputBody.social_links propertyNames.pattern',
  ),
};
// Panel kabuğu her sayfada iner, zod'u taşımaz: sepet kutusu ve denetim süzgeci sınırlarını buradan okur (WEB-218).
// Orval'ın Zod şemalarıyla eşitlik `contract-rules.test.ts`'te.
const limits = (schema, names, what) =>
  Object.fromEntries(
    Object.entries(names).map(([name, keyword]) => [
      name,
      required(schema?.[keyword], `${what} ${keyword}`),
    ]),
  );
const orderLinesRule = {
  ...limits(
    schemas.CreateOrderInputBody?.properties?.lines,
    { max_lines: 'maxItems' },
    'CreateOrderInputBody.lines',
  ),
  ...limits(
    schemas.OrderLineBody?.properties?.quantity,
    { quantity_min: 'minimum', quantity_max: 'maximum' },
    'OrderLineBody.quantity',
  ),
};
const orderKeyRule = limits(
  spec.paths?.['/api/v1/orgs/{org_id}/orders']?.post?.parameters?.find(
    ({ name }) => name === 'Idempotency-Key',
  )?.schema,
  { min: 'minLength', max: 'maxLength', pattern: 'pattern' },
  'createOrder Idempotency-Key',
);
const auditActionRule = limits(
  schemas.QueryOrgInputBody?.properties?.action,
  { max: 'maxLength', pattern: 'pattern' },
  'QueryOrgInputBody.action',
);
for (const problem of failureReasons) {
  if (!problems.some((p) => p.code === problem)) {
    throw new Error(`gen-contract: x-koro-failure-reasons kodu problems.json'da yok: ${problem}`);
  }
}
write(
  'contract-rules.ts',
  'api/openapi.yaml x-koro-export-base-fields, x-koro-failure-reasons, UpdateClubInputBody.social_links, createOrder, queryOrgAuditEvents',
  `import type { ProblemCode } from './problem-codes';

/** createEventExport taban sütunları (belgesel; yanıt sütunları \`answers.<anahtar>\`, kural Go'da authz sonrası). */
export const EXPORT_BASE_FIELDS = ${JSON.stringify(exportBaseFields, null, 2)} as const;

/** DispatchDTO.failure_reason değerleri (problems.json kodları; enum değil, ileriye uyum). */
export const FAILURE_REASONS = ${JSON.stringify(failureReasons, null, 2)} as const satisfies readonly ProblemCode[];

/** updateClub.social_links: en çok \`max\` bağlantı, ağ adı \`name_pattern\`. */
export const SOCIAL_LINKS_RULE = ${JSON.stringify(socialRule, null, 2)} as const;

/** createOrder.lines: satır sayısı ve satırın adedi. */
export const ORDER_LINES_RULE = ${JSON.stringify(orderLinesRule, null, 2)} as const;

/** createOrder \`Idempotency-Key\` başlığı. */
export const ORDER_KEY_RULE = ${JSON.stringify(orderKeyRule, null, 2)} as const;

/** queryOrgAuditEvents.action: eylem adı. */
export const AUDIT_ACTION_RULE = ${JSON.stringify(auditActionRule, null, 2)} as const;
`,
);

// 5. Denetim kaydının tür listesi (BE-312): enum değil, yeni tür gelebilir; bilinmeyen değer olduğu gibi gösterilir.
const auditResourceTypes = required(
  schemas.AuditEventDTO?.properties?.resource_type?.['x-koro-audit-resource-types'],
  'AuditEventDTO.resource_type x-koro-audit-resource-types',
);
write(
  'audit-resource-types.ts',
  'api/openapi.yaml AuditEventDTO.resource_type x-koro-audit-resource-types',
  `export const AUDIT_RESOURCE_TYPES = ${JSON.stringify(auditResourceTypes, null, 2)} as const;
`,
);

console.log(
  `gen-contract: ${problems.length} hata kodu, ${linkPaths.length} bağlantı biçimi, ${Object.keys(sortedRules).length} yükleme amacı, ${exportBaseFields.length} dışa aktarma sütunu, ${failureReasons.length} dağıtım nedeni, ${auditResourceTypes.length} denetim kaydı türü`,
);
