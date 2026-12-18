import { appendFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

import type { FullConfig, FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter';

/**
 * Koşu sonu özeti (WEB-140): üretilmeyen ekranlar nedenleriyle (koşu yarıda kesildiyse sırası gelmeyenler dahil).
 * Günlüğe, GitHub Actions'ta iş özetine de (`GITHUB_STEP_SUMMARY`) yazılır. Çıkış kodunu Playwright verir.
 */
export default class Ozet implements Reporter {
  private suite: Suite | undefined;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onEnd(sonuc: FullResult) {
    const testler = this.suite?.allTests() ?? [];
    const atlanan = testler.filter((t) => t.results.at(-1)?.status === 'skipped');
    const eksik = testler.filter((t) => !atlanan.includes(t) && !t.ok());
    const satirlar = [
      `## Ekran görüntüleri: ${sonuc.status}`,
      '',
      `${testler.length} ekran: ${testler.length - atlanan.length - eksik.length} tamam, ${eksik.length} üretilmedi ya da hatalı, ${atlanan.length} atlandı.`,
      ...bolum('Üretilmeyen ya da hatalı', eksik, neden),
      ...bolum(
        'Atlanan',
        atlanan,
        (t) => t.annotations.find((a) => a.type === 'skip')?.description,
      ),
    ];
    const metin = `${satirlar.join('\n')}\n`;
    console.log(`\n${metin}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, metin);
  }
}

function bolum(
  baslik: string,
  testler: readonly TestCase[],
  aciklama: (test: TestCase) => string | undefined,
): string[] {
  if (testler.length === 0) return [];
  return [
    '',
    `### ${baslik}`,
    '',
    ...testler.map((t) => `- \`${t.parent.title}\` ${t.title}: ${aciklama(t) ?? 'neden yok'}`),
  ];
}

function neden(test: TestCase): string {
  const son = test.results.at(-1);
  if (!son) return 'koşmadı (koşu yarıda kesildi)';
  const ileti = stripVTControlCharacters(son.error?.message ?? '').split('\n')[0];
  return ileti || son.status;
}
