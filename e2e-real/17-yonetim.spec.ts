import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import { postPath } from '@/features/public/paths';
import {
  ADMIN_PATHS,
  DATA_REQUESTS_PATH,
  orgPanelPaths,
  SECURITY_PATH,
  universityPanelPaths,
} from '@/lib/routes';

import { UUID } from './commerce';
import { fmt, startsWith } from './data';
import { DEMO, RUN } from './env';
import { emailLink } from './mailpit';
import {
  api,
  myOrgId,
  openUser,
  passwordOf,
  reauthTotp,
  registerAccount,
  signIn,
  signInStaff,
  submitLogin,
} from './session';
import { rememberAccount } from './state';
import { expect, test } from './test';
import { freshTotp } from './totp';

/**
 * Platform yönetimi (WEB-205; kabul K1.10 ve K6.1): üniversite + temsilci daveti, kullanıcı yönetimi, moderasyon kararı,
 * bu kararların denetim kaydı ve KVKK talebi. Her test kendi üniversitesini, hesabını, duyurusunu ve talebini kurar;
 * birbirine bağlı değildir. Yönetici (`DEMO.admin2`) ve veri koruma sorumlusu (`DEMO.dpo`) yalnız bu dosyada açılır:
 * başka dosyalarla paralel koşabilir. İkisinin oturumu testler arasında ortak (`beforeAll`): her testte yeniden giriş yeni
 * TOTP adımını (≤ 30 sn) beklerdi. Yetkisiz hesabın aynı uçlardan 403 aldığı 18'de.
 */
test.describe.configure({ mode: 'default' });

let admin: Page;
let dpo: Page;

test.beforeAll(async ({ browser }) => {
  [admin, dpo] = await Promise.all([openUser(browser), openUser(browser)]);
  await Promise.all([
    signInStaff(admin, DEMO.admin2, { relogin: false }),
    signInStaff(dpo, DEMO.dpo, { relogin: false }),
  ]);
});

test.afterAll(async () => {
  await Promise.all([admin.context().close(), dpo.context().close()]);
});

/** Yönetici denetim kaydında işlem kodu + kayıt kimliğiyle arar; dönen satırlar (en yeni önce). */
async function searchAudit(action: string, resourceId: string) {
  const main = admin.getByRole('main');
  const search = tr.admin.audit.search;
  await admin.goto(ADMIN_PATHS.audit);
  await main.getByLabel(search.action, { exact: true }).fill(action);
  await main.getByLabel(search.resourceId, { exact: true }).fill(resourceId);
  await main.getByRole('button', { name: search.submit, exact: true }).click();
  const rows = main.getByRole('region', { name: search.results, exact: true }).locator('ol > li');
  await expect(rows.first()).toBeVisible();
  return rows;
}

test('yönetici üniversite açıp temsilcisini davet eder; temsilci e-postadaki bağlantıyla kabul eder, MFA kurar ve üniversite panelini görür', async ({
  page,
}) => {
  const name = `Gerçek Uçtan Uca Üniversitesi ${RUN}`;
  const rep = await registerAccount(page, 'university');
  const adminMain = admin.getByRole('main');

  await test.step('yönetici üniversiteyi açar', async () => {
    const form = tr.admin.universities.form;
    await admin.goto(ADMIN_PATHS.universities);
    const create = adminMain.getByRole('region', { name: form.createTitle, exact: true });
    await create.getByLabel(form.name, { exact: true }).fill(name);
    await create.getByLabel(form.city, { exact: true }).fill('İstanbul');
    await create
      .getByRole('radio', { name: tr.university.overview.types.other, exact: true })
      .check();
    await create.getByLabel(form.yokCode, { exact: true }).fill(`e2e-${RUN}`);
    await create.getByRole('button', { name: form.create, exact: true }).click();
    await admin.waitForURL(new RegExp(`${ADMIN_PATHS.university(UUID)}$`));
    await expect(adminMain.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  });

  const link = await test.step('yönetici temsilciyi davet eder', async () => {
    const invitations = tr.members.invitations;
    await adminMain
      .getByRole('link', { name: tr.admin.universities.detail.orgLink, exact: true })
      .click();
    await adminMain
      .getByRole('link', { name: tr.admin.orgs.detail.panelInvitations, exact: true })
      .click();
    await adminMain.getByLabel(invitations.email, { exact: true }).fill(rep);
    await adminMain
      .getByLabel(invitations.role, { exact: true })
      .selectOption({ label: tr.org.roles.university_rep });
    const since = new Date();
    await adminMain.getByRole('button', { name: invitations.submit, exact: true }).click();
    await expect(adminMain.getByText(invitations.sent, { exact: true })).toBeVisible();
    return emailLink(rep, 'accept-invitation', { since });
  });

  const main = page.getByRole('main');
  const invitation = tr.invitations;

  await test.step('temsilci e-postadaki bağlantıda girer ve kabul eder', async () => {
    await page.goto(link);
    await expect(main.getByText(invitation.signInIntro, { exact: true })).toBeVisible();
    await submitLogin(page, rep);
    await expect(main.getByText(name, { exact: true })).toBeVisible();
    await expect(
      main.getByText(fmt(invitation.summary.manager, { role: tr.org.roles.university_rep }), {
        exact: true,
      }),
    ).toBeVisible();
    await main.getByRole('button', { name: invitation.submit, exact: true }).click();
    await expect(main.getByRole('heading', { name: invitation.acceptedTitle })).toBeVisible();
  });

  const overview = tr.university.overview;
  const stats = main.getByRole('region', { name: tr.stats.university.students.title, exact: true });

  await test.step('yeniden girer; başvurular iki adımlı doğrulama ister, temsilci kurar', async () => {
    // Yönetim rolü verilince Go oturumları kapatır: aynı sayfadan yeniden giriş, dönüşte üniversitenin paneli.
    await main.getByRole('link', { name: invitation.reloginLink, exact: true }).click();
    await submitLogin(page, rep);
    await expect(main.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    await expect(stats).toHaveCount(0);
    // İstatistikler sessizce kaybolmaz: aynı uyarı ana sayfada da (WEB-207).
    await expect(main.getByText(tr.org.forbidden.mfaTitle, { exact: true })).toBeVisible();
    await main
      .getByRole('link', { name: startsWith(tr.stats.university.pending.clubClaims) })
      .click();
    await page.waitForURL(/\/sahiplik-talepleri/);
    await expect(main.getByText(tr.org.forbidden.mfaTitle, { exact: true })).toBeVisible();
    await main.getByRole('link', { name: tr.org.forbidden.mfaSetup, exact: true }).click();
    await page.waitForURL(`**${SECURITY_PATH}`);

    const mfa = tr.security.mfa;
    const section = main.getByRole('region', { name: mfa.title, exact: true });
    const password = section.getByLabel(tr.security.reauth.password, { exact: true });
    await password.fill(passwordOf(rep));
    await section.getByRole('button', { name: mfa.enrollSubmit, exact: true }).click();
    await expect(section.getByRole('heading', { name: mfa.secretTitle })).toBeVisible();
    const secret = (await section.locator('code').innerText()).replace(/\s+/g, '');
    const { code, step } = await freshTotp(secret, undefined);
    await section.getByLabel(mfa.code, { exact: true }).fill(code);
    await password.fill(passwordOf(rep));
    await section.getByRole('button', { name: mfa.confirmSubmit, exact: true }).click();
    await expect(section.getByRole('heading', { name: mfa.codesTitle })).toBeVisible();
    rememberAccount(rep, { totpSecret: secret, lastStep: step });
    await section.getByRole('button', { name: mfa.codesDone, exact: true }).click();
    await expect(section.getByText(mfa.statusOn, { exact: true })).toBeVisible();
  });

  await test.step('temsilci üniversite panelini görür', async () => {
    const home = orgPanelPaths(
      'university',
      await myOrgId(page, 'university', 'university_rep'),
    ).home;
    await page.goto(home);
    await expect(main.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    // MFA'lı oturumda Go istatistikleri verir; ekip temsilcinin, davetler yalnız platform yöneticisinin.
    await expect(stats).toBeVisible();
    await expect(main.getByRole('link', { name: overview.members, exact: true })).toBeVisible();
    await expect(main.getByRole('link', { name: overview.invitations, exact: true })).toHaveCount(
      0,
    );
    await page.goto(universityPanelPaths(home).clubClaims);
    await expect(main.getByText(tr.university.claims.intro, { exact: true })).toBeVisible();
    await expect(main.getByText(tr.org.forbidden.mfaTitle, { exact: true })).toHaveCount(0);
  });
});

test('yönetici hesabı bulur, askıya alır ve askıyı kaldırır; iki karar da denetim kaydında', async ({
  page,
}) => {
  const email = await registerAccount(page, 'student', { label: 'aski' });
  await signIn(page, email);
  const { user_id: userId } = await api<{ user_id: string }>(page, 'GET', '/api/v1/me');
  const adminMain = admin.getByRole('main');
  const main = page.getByRole('main');
  const actions = tr.admin.users.actions;
  const statuses = tr.admin.users.statuses;
  const status = adminMain.locator(`dt:text-is("${tr.admin.users.detail.status}") + dd`);
  const suspendReason = `Uçtan uca test: askıya alma ${RUN}`;
  const unsuspendReason = `Uçtan uca test: askının kaldırılması ${RUN}`;

  /** Gerekçeli eylem: düğme formu açar, gerekçe yazılır, aynı adlı düğme gönderir. */
  const act = async (label: string, reason: string, done: string) => {
    await adminMain.getByRole('button', { name: label, exact: true }).click();
    const form = adminMain.getByRole('group', { name: label, exact: true });
    await form.getByLabel(actions.reason, { exact: true }).fill(reason);
    await form.getByRole('button', { name: label, exact: true }).click();
    await expect(adminMain.getByText(done, { exact: true })).toBeVisible();
  };

  await test.step('yönetici hesabı e-postasıyla bulur', async () => {
    const search = tr.admin.users.search;
    await admin.goto(ADMIN_PATHS.users);
    await adminMain.getByLabel(search.q, { exact: true }).fill(email);
    await adminMain.getByRole('button', { name: search.submit, exact: true }).click();
    const results = adminMain.getByRole('region', { name: search.results, exact: true });
    await expect(results.getByRole('link')).toHaveCount(1);
    await expect(results.getByText(email)).toBeVisible();
    await results.getByRole('link').click();
    await admin.waitForURL(`**${ADMIN_PATHS.user(userId)}`);
    await expect(status).toHaveText(statuses.active);
  });

  await test.step('askıya alır: hesabın oturumu düşer, yeniden giremez', async () => {
    await act(actions.suspend, suspendReason, actions.done.suspend);
    await expect(status).toHaveText(statuses.suspended);
    await page.goto('/panel');
    await page.waitForURL(/\/giris(\?|$)/);
    await submitLogin(page, email);
    await expect(main.getByText(tr.errors.identity.invalid_credentials)).toBeVisible();
  });

  await test.step('askıyı kaldırır: hesap yeniden girer', async () => {
    await act(actions.unsuspend, unsuspendReason, actions.done.unsuspend);
    await expect(status).toHaveText(statuses.active);
    await signIn(page, email);
    await expect(page.locator('main#main h1')).toBeVisible();
  });

  await test.step('iki karar da gerekçesiyle denetim kaydında', async () => {
    const rows = await searchAudit('identity.user.suspend', userId);
    await expect(rows).toHaveCount(2);
    for (const reason of [suspendReason, unsuspendReason]) {
      const row = rows.filter({ hasText: reason });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(tr.audit.outcomes.success);
    }
  });
});

test('yönetici şikâyet edilen duyuruyu kaldırır; karar denetim kaydında, duyuru okura kapanır', async ({
  page,
  browser,
}) => {
  const title = `Gerçek uçtan uca duyurusu ${RUN}`;
  const details = `Uçtan uca testin şikâyeti ${RUN}`;
  const main = page.getByRole('main');
  const adminMain = admin.getByRole('main');

  // Hazırlık: demo kulüp duyuruyu yayımlar (duyuru yazma akışı bu testin konusu değil).
  const club = await openUser(browser);
  await signIn(club, DEMO.clubAdmin);
  const orgId = await myOrgId(club, 'club', 'club_admin');
  const { post_id: postId } = await api<{ post_id: string }>(
    club,
    'POST',
    `/api/v1/orgs/${orgId}/posts`,
    {
      kind: 'text',
      title,
      body_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sentetik duyuru.' }] }],
      },
      publish: true,
    },
    { idempotent: true },
  );
  await club.context().close();

  const reportId = await test.step('okur duyuruyu şikâyet eder', async () => {
    const report = tr.feed.report;
    await signIn(page, await registerAccount(page, 'student', { label: 'sikayet' }));
    await page.goto(postPath(postId));
    await expect(main.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    await main.getByRole('button', { name: tr.feed.menu, exact: true }).click();
    await page.getByRole('menuitem', { name: report.openPost, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: report.sheetTitle });
    await sheet.getByRole('radio', { name: report.reasons.spam, exact: true }).check();
    await sheet.getByLabel(report.details, { exact: true }).fill(details);
    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/v1/reports',
    );
    await sheet.getByRole('button', { name: report.submit, exact: true }).click();
    await expect(main.getByText(report.created, { exact: true })).toBeVisible();
    return ((await (await created).json()) as { report_id: string }).report_id;
  });

  await test.step('yönetici şikâyeti açar, duyuruyu kaldırır ve şikâyeti kapatır', async () => {
    const report = tr.admin.moderation.report;
    const post = tr.admin.moderation.post;
    await admin.goto(ADMIN_PATHS.reports);
    // Kuyruk satırı duyurunun başlığını taşır (BE-300 `target_name`).
    const row = adminMain.getByRole('link', { name: startsWith(title) });
    await expect(row).toHaveAttribute('href', new RegExp(`${ADMIN_PATHS.report(reportId)}$`));
    await row.click();
    await expect(adminMain.getByText(startsWith(title)).first()).toBeVisible();
    await expect(adminMain.getByText(details, { exact: true })).toBeVisible();

    const decision = adminMain.getByRole('region', { name: report.moderatePost, exact: true });
    await decision.getByRole('radio', { name: post.actions.remove, exact: true }).check();
    await decision
      .getByLabel(post.reasonCode, { exact: true })
      .selectOption({ label: tr.admin.moderation.reasonCodes.spam });
    await decision.getByRole('button', { name: post.submit, exact: true }).click();
    await expect(adminMain.getByText(report.done.moderated, { exact: true })).toBeVisible();

    const resolve = adminMain.getByRole('region', { name: report.resolveTitle, exact: true });
    await resolve.getByRole('radio', { name: report.resolutions.actioned, exact: true }).check();
    await resolve.getByRole('button', { name: report.resolveSubmit, exact: true }).click();
    await expect(adminMain.getByText(report.done.actioned, { exact: true })).toBeVisible();
  });

  await test.step('karar denetim kaydında', async () => {
    const rows = await searchAudit('feed.post.moderate', postId);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(tr.audit.outcomes.success);
    await rows.getByText(tr.admin.audit.search.technical, { exact: true }).click();
    await expect(rows).toContainText('"action": "remove"');
    await expect(rows).toContainText('"reason_code": "spam"');
  });

  await test.step('duyuru okura kapanır', async () => {
    // Sayfa önbelleğini Go'nun yayın webhook'u boşaltır (worker): adres kısa sürede "yok" der.
    await expect(async () => {
      await page.goto(postPath(postId));
      await expect(
        page.getByRole('heading', { level: 1, name: tr.errorPages.notFound.title }),
      ).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 60_000 });
  });
});

test('öğrenci KVKK talebi açar; veri koruma sorumlusu ve yönetici onaylar, yanıt öğrenciye ulaşır', async ({
  page,
}) => {
  const details = `Uçtan uca testin talebi ${RUN}`;
  const answer = `Uçtan uca testin yanıtı ${RUN}`;
  const main = page.getByRole('main');
  const requests = tr.kvkk.requests;

  const dsrId = await test.step('öğrenci talebi açar', async () => {
    await signIn(page, await registerAccount(page, 'student', { label: 'kvkk' }));
    await page.goto(DATA_REQUESTS_PATH);
    await main.getByRole('button', { name: requests.newButton, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: requests.newTitle });
    await sheet.getByRole('radio', { name: requests.types.profiling_access, exact: true }).check();
    await sheet.getByLabel(requests.details, { exact: true }).fill(details);
    await sheet.getByRole('button', { name: requests.submit, exact: true }).click();
    await main.getByRole('link', { name: startsWith(requests.detailLink) }).click();
    await page.waitForURL(new RegExp(`${DATA_REQUESTS_PATH}/${UUID}$`));
    await expect(main.getByText(requests.statuses.received, { exact: true })).toBeVisible();
    return new URL(page.url()).pathname.split('/').pop()!;
  });

  const dsr = tr.admin.privacy.dsr;
  const open = async (staff: Page) => {
    await staff.goto(ADMIN_PATHS.dataRequests);
    await staff.locator(`a[href$="${ADMIN_PATHS.dataRequest(dsrId)}"]`).click();
    await expect(staff.getByRole('main').getByText(details, { exact: true })).toBeVisible();
  };
  /** Onay düğmesi yerinde soru açar; aynı adlı ikinci düğme onaylar. */
  const approve = async (staff: Page, stage: 'first' | 'second') => {
    const copy = dsr.actions.approve[stage];
    const staffMain = staff.getByRole('main');
    await staffMain.getByRole('button', { name: copy.submit, exact: true }).click();
    await staffMain
      .getByRole('group', { name: copy.confirm, exact: true })
      .getByRole('button', { name: copy.submit, exact: true })
      .click();
    await expect(staffMain.getByText(dsr.actions.done.approved, { exact: true })).toBeVisible();
  };

  const dpoMain = dpo.getByRole('main');
  await test.step('veri koruma sorumlusu birinci onayı verir', async () => {
    await open(dpo);
    await approve(dpo, 'first');
  });

  await test.step('platform yöneticisi ikinci onayı verir', async () => {
    await open(admin);
    await approve(admin, 'second');
  });

  await test.step('veri koruma sorumlusu yanıtlayıp tamamlar', async () => {
    const complete = dsr.actions.complete;
    await dpo.reload();
    const section = dpoMain.getByRole('region', { name: complete.title, exact: true });
    await section.getByLabel(complete.ack, { exact: true }).check();
    await section.getByLabel(complete.responseSummary, { exact: true }).fill(answer);
    await section
      .getByLabel(tr.security.reauth.totpCode, { exact: true })
      .fill(await reauthTotp(DEMO.dpo));
    await section.getByRole('button', { name: complete.submit, exact: true }).click();
    await expect(dpoMain.getByText(dsr.actions.done.completed, { exact: true })).toBeVisible();
  });

  await test.step('öğrenci yanıtı görür', async () => {
    await page.reload();
    await expect(main.getByText(requests.statuses.completed, { exact: true })).toBeVisible();
    await expect(main.getByText(answer, { exact: true })).toBeVisible();
  });
});
