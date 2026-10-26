import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { orgNavItems } from '@/features/org/nav';
import { orgPanelPaths, universityPanelPaths } from '@/lib/routes';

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
    // Kulüp gezinmesi kendi listesiyle (WEB-010 + WEB-011 iletişim + WEB-012 ticaret öğeleri).
    expect(orgNavItems('club', 'club_admin', orgPanelPaths('club', ORG))).toHaveLength(14);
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
