import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { orgNav } from '@/features/org/nav';
import { sellerManagerHint } from '@/features/org/roles';
import { orgPanelPaths, universityPanelPaths } from '@/lib/routes';

import { decisionOutcome, platformApproved } from './offering';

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

  it('temsilci ekip ve onayları görür, platformun yönettiği davetleri görmez', () => {
    const nav = orgNav('university', 'university_rep', paths, { commerce: true });
    expect(nav.items.map((i) => i.key)).toEqual([
      'home',
      'approvals',
      'clubs',
      'sponsorship',
      'finance',
    ]);
    expect(nav.items.find((i) => i.key === 'approvals')?.tabs.map((t) => t.href)).toEqual([
      uni.offeringApprovals,
      uni.clubClaims,
    ]);
    expect(nav.items.find((i) => i.key === 'clubs')).toEqual({
      key: 'clubs',
      icon: 'building',
      href: uni.clubs,
      tabs: [],
    });
    expect(nav.footer[0]?.tabs.map((t) => t.href)).toEqual([
      paths.profile,
      paths.members,
      paths.audit,
    ]);
    // Ticaret kapalıyken Sponsorluk ve Finans yok (Q-91).
    expect(
      orgNav('university', 'university_rep', paths, { commerce: false }).items.map((i) => i.key),
    ).toEqual(['home', 'approvals', 'clubs']);
  });

  it('davet sekmesi yalnızca kuruma üye olmayan platform yöneticisine açık', () => {
    const tabs = (role: string | undefined, platformAdmin: boolean) =>
      orgNav('university', role, paths, { commerce: false, platformAdmin }).footer.flatMap((item) =>
        item.tabs.map((tab) => tab.href),
      );
    expect(tabs(undefined, true)).toContain(paths.invitations);
    expect(tabs(undefined, false)).not.toContain(paths.invitations);
    expect(tabs('university_rep', true)).not.toContain(paths.invitations);
    expect(tabs('career_staff', true)).not.toContain(paths.invitations);
  });

  it('kariyer merkezi k-cs sekmelerini görmez; üye olmayan platform yöneticisi hepsini görür', () => {
    // Ticarette yalnız okunan listeler: paketler (`list_org`), satışlar ve iade talepleri (`list_sales`).
    const nav = orgNav('university', 'career_staff', paths, { commerce: true });
    expect(
      nav.items.map((i) => ({ key: i.key, href: i.href, tabs: i.tabs.map((t) => t.key) })),
    ).toEqual([
      { key: 'home', href: paths.home, tabs: [] },
      { key: 'clubs', href: uni.clubs, tabs: [] },
      { key: 'sponsorship', href: paths.offerings, tabs: ['packages', 'sales', 'salesRefunds'] },
    ]);
    expect(nav.footer).toEqual([]);
    const all = orgNav('university', undefined, paths, { commerce: true, platformAdmin: true });
    expect(
      [...all.items, ...all.footer].flatMap((i) =>
        i.tabs.length > 0 ? i.tabs.map((t) => t.href) : [i.href],
      ),
    ).toHaveLength(15);
  });
});

describe('satıcı ticareti ipucu (WEB-031, 03 §5.13–5.18 k-cs)', () => {
  it('kariyer merkezi yalnız okur; kulüp yöneticisi, temsilci ve rolü bilinmeyen (platform) yazma ekranlarını görür', () => {
    expect(sellerManagerHint('career_staff')).toBe(false);
    expect(sellerManagerHint('university_rep')).toBe(true);
    expect(sellerManagerHint('club_admin')).toBe(true);
    expect(sellerManagerHint(undefined)).toBe(true);
  });
});

describe('teklif gösterimi', () => {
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
      /\buse(ListUniversityOfferingApprovals|DecideUniversityOfferingApproval|AdminListClubClaims|AdminGetClubClaim|AdminDecideClubClaim|QueryOrgAuditEvents)\b|['"]use cache['"]/.test(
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
