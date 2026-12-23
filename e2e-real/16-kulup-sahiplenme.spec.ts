import type { Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import { clubPath } from '@/features/public/paths';
import type { ClubCardList } from '@/lib/api/generated/model';
import {
  ADMIN_PATHS,
  CLUB_CLAIMS_PATH,
  newClubClaimPath,
  orgPanelPaths,
  universityPanelPaths,
} from '@/lib/routes';

import { fmt, syntheticPdf } from './data';
import { DEMO } from './env';
import { DOCUMENT_STUDENT, unclaimedClub } from './onboarding';
import {
  accountEmail,
  api,
  myOrgId,
  openUser,
  signIn,
  signInStaff,
  signInWithMfa,
} from './session';
import { accountState } from './state';
import { expect, test } from './test';

/**
 * Kulüp sahiplenme onayı (WEB-071; uyum #7, #116; kabul K2.2). Kararı kimin verdiğini Go belirler (E-21): hassas olmayan
 * kulüpte üniversitenin temsilcisi, hassas kulüpte (ve temsilcisiz üniversitede, 7 günü geçen talepte) platform yöneticisi.
 * İki yol da sınanır; onaylanan öğrenci aynı işlemde kulüp yöneticisi olur (Go oturumlarını kapatır, yeniden girer).
 * Hassas kulüp testi demo öğrenciyi kulüp yöneticisi yapar: bu dosya takımın sonunda kalmalı ya da sonraki dosyalar bunu
 * bilmeli.
 */
const form = tr.clubClaims.form;
const claims = tr.university.claims;
const statuses = tr.follows.claimStatuses;
const EVIDENCE = 'Yonetim kurulu tutanagi (uctan uca test, sentetik).';

/**
 * Sahiplenme formunu rol + kanıt dosyasıyla gönderir (kanıt yalnız dosya, koro-design#3 A7). `scope`: başvuru sayfasının `main`'i ya da kulüp sayfasının
 * "Kulübü sahiplen" penceresi (WEB-109; Radix portalı, `main` dışında).
 */
async function fillClaim(scope: Locator) {
  await scope.getByLabel(form.role, { exact: true }).fill('Başkan');
  await scope
    .getByLabel(form.evidenceFile, { exact: true })
    .setInputFiles(syntheticPdf('tutanak.pdf', EVIDENCE));
  await scope.getByRole('button', { name: form.submit, exact: true }).click();
}

/** Talep "Kulüplerim → Sahiplenme"de "İnceleniyor" görünür. */
async function expectClaimPending(page: Page) {
  await page.waitForURL(`**${CLUB_CLAIMS_PATH}`);
  await expect(page.getByRole('main').getByText(statuses.pending, { exact: true })).toBeVisible();
}

/** Ayrı başvuru sayfasından (`newClubClaimPath`) gönderir: başarıda talepler sayfasına gidilir. */
async function submitClaim(page: Page) {
  await fillClaim(page.getByRole('main'));
  await expectClaimPending(page);
}

/** Karar veren kuyrukta kulübün kartından onaylar; karar bildirimi görünür. */
async function approveClaim(page: Page, clubName: string) {
  const main = page.getByRole('main');
  const card = main
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: clubName, exact: true }) });
  await expect(
    card.getByRole('button', { name: claims.downloadEvidence, exact: true }),
  ).toBeVisible();
  await card.getByRole('radio', { name: tr.university.decision.approved, exact: true }).check();
  await card.getByRole('button', { name: claims.submit, exact: true }).click();
  await expect(
    main.getByText(fmt(claims.approvedNotice, { club: clubName }), { exact: true }),
  ).toBeVisible();
}

/** Öğrenci yeniden girer (rol değişince Go oturumları kapatır): talep onaylı, kendisi kulübün yöneticisi. */
async function expectClubAdmin(page: Page, email: string, clubId: string, clubName: string) {
  await page.context().clearCookies();
  await signIn(page, email);
  const main = page.getByRole('main');
  await page.goto(CLUB_CLAIMS_PATH);
  await expect(main.getByText(statuses.approved, { exact: true })).toBeVisible();
  expect(await myOrgId(page, 'club', 'club_admin')).toBe(clubId);
  await page.goto(orgPanelPaths('club', clubId).home);
  // Başlık her kulüpte "Ana sayfa" (WEB-197): hangi kulübün paneli olduğunu kurum seçici söyler.
  await expect(
    page.getByRole('button', {
      name: `${clubName} ${tr.org.kinds.club} ${tr.org.switcher.trigger}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(tr.org.nav.items.home);
  // Yöneticinin ana sayfası: Go içgörüleri verir (hassas kulüpte de; Koro ekibi ve düz üye yalnız kısa özeti görür).
  await expect(
    main.getByRole('region', { name: tr.club.home.sayilar.baslik, exact: true }),
  ).toBeVisible();
  // Yönetim menüsü (WEB-096): yönetici kulübün Etkinlikler, Sonuçlar ve Üyeler öğelerini görür.
  const menu = page.getByRole('navigation', { name: tr.panel.nav });
  for (const item of ['events', 'results', 'members'] as const) {
    await expect(menu.getByRole('link', { name: tr.org.nav.items[item] })).toBeVisible();
  }
}

test('öğrenci sahiplenilmemiş kulübe başvurur, üniversite temsilcisi onaylar', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const email = accountEmail('student', DOCUMENT_STUDENT);
  if (!accountState(email).password) {
    throw new Error('Belgeyle doğrulanan öğrenci yok: 15-ogrenci-belgesi-onayi düşmüş olmalı');
  }
  await signIn(page, email);
  const club = await unclaimedClub(page);

  await test.step('öğrenci kulübün sayfasından başvurur', async () => {
    const main = page.getByRole('main');
    await page.goto(clubPath(club.slug));
    // Sahiplenilmemiş kulüpte üst bant ve tik yok (07 §6.3); sayfanın en altında "Bu kulübü yönetiyor musun?
    // Sahiplen" (WEB-109: düğme, başvuru formunu S1 `#sahiplen-sheet` penceresinde açar).
    await expect(main.getByRole('img', { name: tr.koro.club.verified })).toHaveCount(0);
    await expect(main.getByText(tr.clubs.claimPrompt)).toBeVisible();
    await main.getByRole('button', { name: tr.clubs.claim, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: tr.clubClaims.sheet.title });
    await fillClaim(sheet);
    await expect(sheet.getByText(tr.clubClaims.sheet.doneTitle, { exact: true })).toBeVisible();
    await sheet.getByRole('link', { name: tr.clubClaims.sheet.toMyClubs, exact: true }).click();
    await expectClaimPending(page);
  });

  const rep = await openUser(browser);
  await test.step('temsilci kendi kuyruğunda onaylar', async () => {
    await signInWithMfa(rep, DEMO.unclaimedClubRep);
    const uniOrg = await myOrgId(rep, 'university', 'university_rep');
    await rep.goto(universityPanelPaths(orgPanelPaths('university', uniOrg).home).clubClaims);
    await approveClaim(rep, club.name);
  });

  await test.step('öğrenci kulübün yöneticisi olur', async () => {
    await expectClubAdmin(page, email, club.club_id, club.name);
  });

  await rep.context().close();
});

test('öğrenci hassas kulübe başvurur, kararı platform yöneticisi verir', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  await signIn(page, DEMO.student);
  const own = await api<{ university: { university_id: string } }>(
    page,
    'GET',
    '/api/v1/me/student-profile',
  );
  const { items } = await api<ClubCardList>(
    page,
    'GET',
    `/api/v1/clubs?university_id=${own.university.university_id}&limit=100`,
  );
  const club = items.find((c) => c.membership_private);
  if (!club) throw new Error('Ana üniversitede hassas demo kulübü yok');

  await page.goto(newClubClaimPath(club.club_id));
  await submitClaim(page);

  const admin = await openUser(browser);
  await test.step('yönetici kuyrukta onaylar', async () => {
    await signInStaff(admin, DEMO.admin);
    await admin.goto(ADMIN_PATHS.clubClaims);
    await approveClaim(admin, club.name);
  });

  await test.step('öğrenci kulübün yöneticisi olur', async () => {
    await expectClubAdmin(page, DEMO.student, club.club_id, club.name);
  });

  await admin.context().close();
});
