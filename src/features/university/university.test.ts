import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { orgNavItems } from '@/features/org/nav';
import { orgPanelPaths, universityPanelPaths } from '@/lib/routes';

import { auditFilter, todayIn } from './audit';
import { basisPointsToPercent, decisionOutcome, kurusToMajor, platformApproved } from './offering';

const ORG = '0190a000-0000-7000-8000-00000000u001';

describe('üniversite paneli yolları ve gezinme (ipucu)', () => {
  const paths = orgPanelPaths('university', ORG);
  const uni = universityPanelPaths(paths.home);

  it('kendi sayfaları panel kökünün altında, Türkçe yol', () => {
    expect(uni).toEqual({
      offeringApprovals: `/universite/${ORG}/teklif-onaylari`,
      clubs: `/universite/${ORG}/kulupler`,
      clubClaims: `/universite/${ORG}/sahiplik-talepleri`,
      audit: `/universite/${ORG}/denetim`,
    });
  });

  it('temsilci her şeyi görür, davetler gezinmede yok (03 k5)', () => {
    expect(orgNavItems('university', 'university_rep', paths).map((i) => i.key)).toEqual([
      'overview',
      'profile',
      'members',
      'offeringApprovals',
      'clubClaims',
      'clubs',
      'audit',
    ]);
  });

  it('kariyer merkezi k-cs öğelerini görmez; üye olmayan (platform) hepsini görür', () => {
    expect(orgNavItems('university', 'career_staff', paths)).toEqual([
      { key: 'overview', href: paths.home },
      { key: 'clubs', href: uni.clubs },
    ]);
    expect(orgNavItems('university', undefined, paths)).toHaveLength(7);
    // Kulüp gezinmesi değişmedi.
    expect(orgNavItems('club', 'club_admin', orgPanelPaths('club', ORG))).toHaveLength(5);
  });
});

describe('denetim kaydı süzgeci', () => {
  const today = '2026-10-26';

  it('varsayılan son 30 gün (bugün dahil)', () => {
    expect(auditFilter({}, today)).toEqual({
      from: '2026-09-27',
      to: today,
      action: undefined,
      invalid: false,
    });
  });

  it('geçerli aralık ve eylem adı korunur; bitiş yoksa bugün', () => {
    expect(
      auditFilter(
        { baslangic: '2026-01-01', bitis: '2026-02-01', islem: 'orgs.member.remove' },
        today,
      ),
    ).toEqual({
      from: '2026-01-01',
      to: '2026-02-01',
      action: 'orgs.member.remove',
      invalid: false,
    });
    expect(auditFilter({ baslangic: '2026-10-01' }, today).to).toBe(today);
  });

  it('geçersiz tarih, ters sıra ya da 366 günden uzun aralık → varsayılan + uyarı', () => {
    for (const search of [
      { baslangic: '2026-02-30' },
      { baslangic: '26-10-01' },
      { baslangic: '2026-10-20', bitis: '2026-10-01' },
      { baslangic: '2025-01-01', bitis: '2026-01-03' },
    ]) {
      const f = auditFilter(search, today);
      expect(f.invalid).toBe(true);
      expect(f.from).toBe('2026-09-27');
    }
    expect(auditFilter({ baslangic: '2025-01-01', bitis: '2026-01-02' }, today).invalid).toBe(
      false,
    );
  });

  it('biçim dışı eylem adı API’ye gitmez', () => {
    const f = auditFilter({ islem: 'DROP TABLE' }, today);
    expect(f.action).toBeUndefined();
    expect(f.invalid).toBe(true);
  });

  it('bugün İstanbul gününe göre', () => {
    expect(todayIn(new Date('2026-10-25T21:30:00Z'))).toBe('2026-10-26');
    expect(todayIn(new Date('2026-10-25T20:30:00Z'))).toBe('2026-10-25');
  });
});

describe('teklif gösterimi', () => {
  it('kuruş ve baz puan yalnız gösterim birimine çevrilir', () => {
    expect(kurusToMajor(150050)).toBe(1500.5);
    expect(basisPointsToPercent(2000)).toBe(20);
  });

  it('karar sonucu Go yanıtından', () => {
    expect(decisionOutcome({ status: 'active' })).toBe('onSale');
    expect(
      decisionOutcome({
        status: 'pending_approval',
        approval: { university_approval_status: 'approved' } as never,
      }),
    ).toBe('awaitingPlatform');
    expect(
      decisionOutcome({
        status: 'draft',
        approval: { university_approval_status: 'rejected' } as never,
      }),
    ).toBe('rejected');
    expect(platformApproved({ approval: { approved_at: '2026-10-20T10:00:00Z' } as never })).toBe(
      true,
    );
  });
});

/**
 * KVKK (WEB-010 kuralı, üniversite paneli): talep/teklif/denetim okumaları sorgu hook'uyla alınmaz (ham istek), kanıt
 * dosyasının imzalı adresi yalnız tıklanınca `openSignedDownload` + `NO_STORE` ile açılır, panelde "use cache" yok.
 */
describe('üniversite panelinde önbellek ve hook yok', () => {
  const src = fileURLToPath(new URL('../..', import.meta.url));
  const roots = ['features/university', 'app/[locale]/(org)/universite'];
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(join(dir, e.name))
        : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
    );
  const files = roots
    .flatMap((root) => walk(join(src, root)))
    .map((path) => ({ path: relative(src, path), text: readFileSync(path, 'utf8') }));

  it('tarama dosya buluyor', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('Orval sorgu/mutation hook’u ve "use cache" yok', () => {
    const offenders = files.filter(({ text }) =>
      /\buse(ListUniversityOfferingApprovals|DecideUniversityOfferingApproval|AdminListClubClaims|AdminGetClubClaim|AdminDecideClubClaim|ListOrgAuditEvents)\b|['"]use cache['"]/.test(
        text,
      ),
    );
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it('kanıt dosyası yalnız talep listesinde, tıklanınca ve önbelleksiz alınır', () => {
    const readers = files.filter(({ text }) => /\badminGetClubClaim\(/.test(text));
    expect(readers.map((f) => f.path)).toEqual(['features/university/components/club-claims.tsx']);
    const text = readers[0]!.text;
    expect(text).toMatch(/adminGetClubClaim\(c\.claim_id, NO_STORE\)/);
    expect(text).toMatch(/openSignedDownload\(/);
  });
});
