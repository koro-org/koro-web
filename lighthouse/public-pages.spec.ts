import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

import { test } from '@playwright/test';

import { CLUB_SLUG, EVENT_ID, EVENT_SLUG } from '../e2e/fixtures';

/**
 * Ana public sayfaların mobil Lighthouse ölçümü (WEB-080). Sürüm sabit, `npx` ile (bağımlılık eklenmez); ayar ve
 * eşikler `lighthouserc.json`, rapor `lighthouse-report/` (CI'da artifact). Eşik ilk sürümde uyarıdır: ölçüm
 * sahte API'yle ve paylaşımlı makinede, kabul listesindeki yeri açık (E-3; DECISIONS-LOG WEB-080).
 */
const LHCI = '@lhci/cli@0.15.1';
const OUTPUT_DIR = 'lighthouse-report';
const PAGES = [
  '/',
  '/etkinlikler',
  '/kulupler',
  `/etkinlikler/${EVENT_ID}-${EVENT_SLUG}`,
  `/kulupler/${CLUB_SLUG}`,
];
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;

type ManifestEntry = {
  url: string;
  isRepresentativeRun: boolean;
  summary: Partial<Record<(typeof CATEGORIES)[number], number>>;
};

test('public sayfalar: mobil Lighthouse', async ({ baseURL }) => {
  try {
    execFileSync(
      'npx',
      [
        '--yes',
        LHCI,
        'autorun',
        '--config=lighthouserc.json',
        ...PAGES.map((page) => `--collect.url=${baseURL}${page}`),
      ],
      { stdio: 'inherit' },
    );
  } finally {
    writeSummary();
  }
});

/** Temsilî koşuların (medyan) skorlarını iş özetine yazar. */
function writeSummary(): void {
  const manifestPath = `${OUTPUT_DIR}/manifest.json`;
  if (!existsSync(manifestPath)) return;
  const entries = (JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[]).filter(
    (entry) => entry.isRepresentativeRun,
  );
  const score = (value: number | undefined) =>
    value === undefined ? '-' : String(Math.round(value * 100));
  const rows = entries.map(
    (entry) =>
      `| ${new URL(entry.url).pathname} | ${CATEGORIES.map((c) => score(entry.summary[c])).join(' | ')} |`,
  );
  const table = [
    '### Lighthouse (mobil, medyan koşu)',
    '',
    '| Sayfa | Performans | Erişilebilirlik | En iyi uygulamalar | SEO |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
    'Eşik (uyarı): performans ≥ 80, diğerleri ≥ 90. Sahte API, paylaşımlı CI makinesi.',
    '',
  ].join('\n');
  console.log(table);
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) appendFileSync(summaryFile, table);
}
