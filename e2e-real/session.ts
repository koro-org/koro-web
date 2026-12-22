import { randomBytes } from 'node:crypto';

import { type Browser, expect, type Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { BASE_URL, DEMO_PASSWORD, RUN } from './env';
import { emailLink } from './mailpit';
import { accountState, rememberAccount } from './state';
import { freshTotp } from './totp';

/**
 * Oturum ve kurulum yardımcıları. Kullanıcının yaptığı işler (kayıt, doğrulama, giriş, MFA adımı, koşul kabulü)
 * arayüzden; yalnız akışın konusu olmayan hazırlık (MFA kaydı, keşfe açılma, iletişim talebi) tarayıcının içinden
 * aynı origin Go'ya (`api`), web istemcisinin yaptığı gibi (`X-Koro-Client: web`, oturum cookie'si).
 */

/** Ek kullanıcı için ayrı tarayıcı bağlamı (cookie'ler ayrı); ayarlar yapılandırmadakiyle aynı. */
export async function openUser(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  });
  return context.newPage();
}

/** Yeni hesabın parolası: e-postanın hiçbir parçasını içermez (Go parola kuralı); uzun ve yaygın olmayan bir parola. */
export function newPassword(): string {
  return `Koro-Uctan-Uca-${randomBytes(6).toString('hex')}`;
}

function mainOf(page: Page) {
  return page.getByRole('main');
}

/** Giriş sayfasından oturum açar; MFA'lı hesapta TOTP adımını geçer, sonra koşul kapısını (istenirse) kabul eder. */
export async function signIn(
  page: Page,
  email: string,
  { acceptTerms = true }: { acceptTerms?: boolean } = {},
): Promise<void> {
  const state = accountState(email);
  await page.goto('/giris');
  const main = mainOf(page);
  await submitLogin(page, email);
  if (state.totpSecret) {
    await expect(main.getByRole('heading', { name: tr.auth.mfa.title })).toBeVisible();
    const { code, step } = await freshTotp(state.totpSecret, state.lastStep);
    rememberAccount(email, { lastStep: step });
    await main.getByLabel(tr.auth.fields.totpCode, { exact: true }).fill(code);
    await main.getByRole('button', { name: tr.auth.mfa.submit, exact: true }).click();
  }
  await page.waitForURL((url) => !/\/giris\/?$/.test(url.pathname), { timeout: 30_000 });
  if (acceptTerms) await acceptTermsIfAsked(page);
}

/** Açık giriş formunu (`/giris`, davet sayfası) doldurup gönderir; sonrası çağıranın. */
export async function submitLogin(page: Page, email: string): Promise<void> {
  const main = mainOf(page);
  await main.getByLabel(tr.auth.fields.email, { exact: true }).fill(email);
  await main.getByLabel(tr.auth.fields.password, { exact: true }).fill(passwordOf(email));
  await main.getByRole('button', { name: tr.auth.login.submit, exact: true }).click();
}

/** Yeniden kabul kapısı (`TermsGate`) panelde görünüyorsa kutuyu işaretleyip kabul eder. */
export async function acceptTermsIfAsked(page: Page): Promise<void> {
  await page.goto('/panel');
  await page.locator('main#main').first().waitFor();
  const gate = page.getByRole('heading', { level: 1, name: tr.terms.gate.title });
  if (await gate.isVisible()) await acceptTerms(page);
}

/** Kapı ekranındaki kabul: kutu + "Kabul et ve devam et"; ekran kalkar. */
export async function acceptTerms(page: Page): Promise<void> {
  const main = mainOf(page);
  await main.getByLabel(tr.terms.gate.accept, { exact: true }).check();
  await main.getByRole('button', { name: tr.terms.gate.submit, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: tr.terms.gate.title })).toBeHidden();
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Tarayıcının içinden aynı origin Go çağrısı (sayfa bu origin'de olmalı); yanıt olduğu gibi (ret beklenen çağrılar). */
export async function apiResponse(
  page: Page,
  method: Method,
  path: string,
  body?: unknown,
  { idempotent = false }: { idempotent?: boolean } = {},
): Promise<{ status: number; text: string }> {
  if (!page.url().startsWith(BASE_URL)) await page.goto('/');
  return page.evaluate(
    async ({ method, path, body, idempotent }) => {
      const headers: Record<string, string> = {
        Accept: 'application/json, application/problem+json',
        'X-Koro-Client': 'web',
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (idempotent) headers['Idempotency-Key'] = crypto.randomUUID();
      const response = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, text: await response.text() };
    },
    { method, path, body, idempotent },
  );
}

/** `apiResponse`, 2xx dışında hata fırlatır; gövdeyi çözer. */
export async function api<T = unknown>(
  page: Page,
  method: Method,
  path: string,
  body?: unknown,
  options?: { idempotent?: boolean },
): Promise<T> {
  const result = await apiResponse(page, method, path, body, options);
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`${method} ${path}: HTTP ${result.status} ${result.text.slice(0, 500)}`);
  }
  return (result.text ? JSON.parse(result.text) : undefined) as T;
}

type Membership = { org_id: string; org_kind: string; role: string };

/**
 * Oturumdaki kullanıcının `kind` türündeki kuruluşunun kimliği (`getMe.memberships`); `role` verilirse o roldeki
 * (demo kulüp yöneticisi başka kulüplerin üyesi de olabilir).
 */
export async function myOrgId(
  page: Page,
  kind: 'club' | 'company' | 'university',
  role?: string,
): Promise<string> {
  const me = await api<{ memberships?: Membership[] }>(page, 'GET', '/api/v1/me');
  const membership = (me.memberships ?? []).find(
    (m) => m.org_kind === kind && (role === undefined || m.role === role),
  );
  if (!membership) throw new Error(`getMe: ${kind}${role ? `/${role}` : ''} üyeliği yok`);
  return membership.org_id;
}

/** Hesabın bu koşudaki parolası (sıfırlandıysa durum dosyasındaki, değilse demo parolası); yeniden doğrulama için. */
export function passwordOf(email: string): string {
  return accountState(email).password ?? DEMO_PASSWORD;
}

/**
 * MFA isteyen rol (şirket sahibi, platform yöneticisi; 03 k-mfa) için oturum: hesapta TOTP yoksa önce parolayla
 * girilir, TOTP kaydedilip onaylanır (sır yalnız durum dosyasında), cookie'ler silinir ve TOTP adımıyla yeniden
 * girilir (oturum MFA doğrulanmış olur). `relogin: false`: TOTP bu çağrıda kurulduysa yeniden girilmez; Go onayda o
 * oturumu da doğrulanmış sayar (`MarkSessionMFA`), sonraki TOTP adımı (≤ 30 sn) beklenmez.
 */
export async function signInWithMfa(
  page: Page,
  email: string,
  { relogin = true }: { relogin?: boolean } = {},
): Promise<void> {
  if (!accountState(email).totpSecret) {
    await signIn(page, email);
    const password = passwordOf(email);
    const enrolment = await api<{ secret_base32: string }>(page, 'POST', '/api/v1/me/mfa/totp', {
      reauth: { password },
    });
    const { code, step } = await freshTotp(enrolment.secret_base32, undefined);
    await api(page, 'POST', '/api/v1/me/mfa/totp/confirm', { code, reauth: { password } });
    rememberAccount(email, { totpSecret: enrolment.secret_base32, lastStep: step });
    if (!relogin) return;
    await page.context().clearCookies();
  }
  await signIn(page, email);
}

/**
 * Parola sıfırlama (giriş sayfasındaki "parolamı unuttum" akışı): istek → Mailpit'teki bağlantı → yeni parola. Demo
 * parolası olmayan platform rolleri (yönetici, finans; 06 H-66) böyle açılır. Yeni parola durum dosyasına yazılır.
 */
export async function resetPassword(page: Page, email: string): Promise<void> {
  await page.goto('/sifre-sifirla');
  const main = mainOf(page);
  const reset = tr.auth.reset;
  await main.getByLabel(reset.email, { exact: true }).fill(email);
  const since = new Date();
  await main.getByRole('button', { name: reset.requestSubmit, exact: true }).click();
  await expect(main.getByRole('heading', { name: reset.requestDoneTitle })).toBeVisible();

  await setPasswordFromEmail(page, email, since);
}

/**
 * E-postadaki parola bağlantısı (sıfırlama ya da aynı adresle yeniden kayıt; BE-268) → "Parolanı belirle". Yeni parola
 * durum dosyasına yazılır.
 */
export async function setPasswordFromEmail(page: Page, email: string, since: Date): Promise<void> {
  const main = mainOf(page);
  const reset = tr.auth.reset;
  await page.goto(await emailLink(email, 'reset-password', { since }));
  const password = newPassword();
  await main.getByLabel(tr.auth.fields.newPassword, { exact: true }).fill(password);
  await main.getByLabel(tr.auth.fields.newPasswordRepeat, { exact: true }).fill(password);
  await main.getByRole('button', { name: reset.linkSubmit, exact: true }).click();
  await expect(main.getByRole('heading', { name: reset.linkDoneTitle })).toBeVisible();
  rememberAccount(email, { password });
}

/**
 * Kayıt bilgilerinin onayı (`SignupDetailsGate`, BE-269): Go `getMe.signup_details_unconfirmed` derse panelde istem
 * çıkar, doğum tarihi eksikse yazılıp onaylanır. Alanı bilmeyen Go'da istem beklenmez.
 */
export async function confirmSignupDetailsIfAsked(page: Page): Promise<void> {
  const me = await api<{ signup_details_unconfirmed?: boolean }>(page, 'GET', '/api/v1/me');
  if (!me.signup_details_unconfirmed) return;
  const main = mainOf(page);
  const prompt = tr.signupDetails.prompt;
  await page.goto('/panel');
  const title = page.getByRole('heading', { level: 1, name: prompt.title });
  await expect(title).toBeVisible();
  const birthDate = main.getByLabel(tr.birthDate.field, { exact: true });
  if (await birthDate.isVisible()) await birthDate.fill(BIRTH_DATE);
  await main.getByRole('button', { name: prompt.submit, exact: true }).click();
  await expect(title).toBeHidden();
}

/**
 * Platform personeli (yönetici, finans) için MFA'lı oturum: hesap bu koşuda henüz açılmadıysa (durum dosyasında parola
 * yok) önce parola sıfırlanır, sonra `signInWithMfa`. Önceki bir dosya hesabı açtıysa yalnız giriş yapılır.
 */
export async function signInStaff(
  page: Page,
  email: string,
  options?: { relogin?: boolean },
): Promise<void> {
  if (!accountState(email).password) await resetPassword(page, email);
  await signInWithMfa(page, email, options);
}

/**
 * Yeniden doğrulama (R) için TOTP kodu: MFA'lı hesapta kanıt kod; Go aynı adımın kodunu ikinci kez kabul etmez, bu
 * yüzden girişte kullanılan adımdan sonrakinin kodu beklenir (en çok 30 sn) ve adım durum dosyasına yazılır.
 */
export async function reauthTotp(email: string): Promise<string> {
  const state = accountState(email);
  if (!state.totpSecret) throw new Error(`${email}: TOTP kurulmamış (önce signInWithMfa)`);
  const { code, step } = await freshTotp(state.totpSecret, state.lastStep);
  rememberAccount(email, { lastStep: step });
  return code;
}

export type Persona = 'student' | 'company' | 'university';

const PERSONA_ADDRESS: Record<Persona, string> = {
  student: 'ogrenci',
  company: 'sirket',
  university: 'universite',
};

/** Yeni öğrenci hesaplarının doğum tarihi. */
const BIRTH_DATE = '2003-05-20';

/** Yeni hesapların sentetik adı (bütün yeni hesaplarda aynı; yönetim kuyruklarında kart bu adla bulunur). */
export const NEW_ACCOUNT_NAME = { first: 'Deniz', last: 'Yılmaz' } as const;

/**
 * Bu koşunun yeni hesabının adresi. Aynı personadan ikinci hesap `label` ister: adres tekildir, kayıtlı adrese ikinci
 * kayıt doğrulama e-postası üretmez (Go adresin varlığını sızdırmaz).
 */
export function accountEmail(persona: Persona, label?: string): string {
  return `gercek.${PERSONA_ADDRESS[persona]}${label ? `.${label}` : ''}.${RUN}@example.test`;
}

/**
 * Arayüzden yeni hesap: kayıt formu (zorunlu kullanım koşulları kutusu) → Mailpit'teki doğrulama bağlantısı →
 * "E-postamı doğrula". Döner: e-posta adresi (parola durum dosyasında).
 */
export async function registerAccount(
  page: Page,
  persona: Persona,
  { label }: { label?: string } = {},
): Promise<string> {
  const email = accountEmail(persona, label);
  const since = await submitRegistration(page, persona, email);
  await page.goto(await emailLink(email, 'verify-email', { since }));
  await mainOf(page)
    .getByRole('button', { name: tr.auth.verify.confirmSubmit, exact: true })
    .click();
  await expect(mainOf(page).getByRole('heading', { name: tr.auth.verify.doneTitle })).toBeVisible();
  return email;
}

/** Kayıt formu → "E-postanı kontrol et."; döner: gönderim anı (Mailpit araması). Parola durum dosyasına yazılır. */
export async function submitRegistration(
  page: Page,
  persona: Persona,
  email: string,
): Promise<Date> {
  const password = newPassword();
  await page.goto('/kayit');
  const main = mainOf(page);
  // Kayıt adım adım (koro-design B13, WEB-110): kişi türü → hesap → bilgiler.
  const next = main.getByRole('button', { name: tr.auth.register.continue, exact: true });
  await main.getByLabel(tr.auth.personas[persona], { exact: true }).check();
  await next.click();
  await main.getByLabel(tr.auth.fields.email, { exact: true }).fill(email);
  await main.getByLabel(tr.auth.fields.password, { exact: true }).fill(password);
  await next.click();
  await main.getByLabel(tr.auth.fields.firstName, { exact: true }).fill(NEW_ACCOUNT_NAME.first);
  await main.getByLabel(tr.auth.fields.lastName, { exact: true }).fill(NEW_ACCOUNT_NAME.last);
  if (persona === 'student') {
    await main.getByLabel(tr.auth.fields.birthDate, { exact: true }).fill(BIRTH_DATE);
  }
  // 2. adımda tek kutu vardır: zorunlu kullanım koşulları (isteğe bağlı rızalar kayıtta sorulmaz; WEB-128).
  await main.getByRole('checkbox').check();
  const since = new Date();
  await main.getByRole('button', { name: tr.auth.register.submit, exact: true }).click();
  await expect(main.getByRole('heading', { name: tr.auth.register.doneTitle })).toBeVisible();
  rememberAccount(email, { password });
  return since;
}
