import tr from '@/messages/tr.json' with { type: 'json' };

import { fmt, localDateTime } from './data';
import { DEMO, RUN } from './env';
import { myOrgId, openUser, signIn } from './session';
import { expect, test } from './test';

/**
 * Kulüp etkinlik oluşturur, öğrenci kaydolup biletini açar (kritik akışlar 3 + 4). Kulüp: taslak (`createEvent`) →
 * boş kayıt formunun ilk sürümü (`publishEventForm`; kayıtlı etkinlik yayımlı form ister) → yayımla
 * (`publishEvent`). Öğrenci: public etkinlik sayfasındaki oturumlu delik (`RegistrationAction`) → `registerForEvent` →
 * kayıt → bilet (QR + giriş kodu, Go'dan tarayıcıda okunur).
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

test('kulüp etkinlik açıp yayımlar; öğrenci kaydolur ve biletini görür', async ({
  page,
  browser,
}) => {
  const form = tr.eventsManage.form;
  const title = `Gerçek Uçtan Uca Buluşması ${RUN}`;
  const slug = `gercek-uctan-uca-${RUN}`;

  // Kulüp yöneticisi: taslak.
  await signIn(page, DEMO.clubAdmin);
  const orgId = await myOrgId(page, 'club', 'club_admin');
  await page.goto(`/kulup/${orgId}/etkinlikler/yeni`);
  const main = page.getByRole('main');
  await main.getByLabel(form.title, { exact: true }).fill(title);
  await main.getByLabel(form.slug, { exact: true }).fill(slug);
  await main.getByLabel(form.summary, { exact: true }).fill('Uçtan uca testin etkinliği.');
  await main.getByLabel(form.startsAt, { exact: true }).fill(localDateTime(21, 10));
  await main.getByLabel(form.endsAt, { exact: true }).fill(localDateTime(21, 12));
  await main.getByLabel(form.locationName, { exact: true }).fill('Kongre Merkezi');
  await main.getByLabel(form.city, { exact: true }).fill('İstanbul');
  await main.getByRole('button', { name: form.create, exact: true }).click();
  await page.waitForURL(new RegExp(`/kulup/${orgId}/etkinlikler/${UUID}$`));
  const eventId = new RegExp(`(${UUID})$`).exec(new URL(page.url()).pathname)![1]!;

  // Boş kayıt formunun ilk sürümü.
  await page.goto(`/kulup/${orgId}/etkinlikler/${eventId}/form`);
  await main.getByRole('button', { name: tr.formBuilder.publish.submit, exact: true }).click();
  await expect(main.getByText(fmt(tr.formBuilder.publish.done, { version: 1 }))).toBeVisible();

  // Yayımla (onay adımıyla).
  await page.goto(`/kulup/${orgId}/etkinlikler/${eventId}`);
  const status = tr.eventsManage.status;
  await main.getByRole('button', { name: status.publish, exact: true }).click();
  await main
    .getByRole('button', { name: fmt(tr.appShell.actions.confirm, { action: status.publish }) })
    .click();
  await expect(main.getByText(status.draftNote)).toBeHidden();

  // Öğrenci: public sayfadan kayıt, sonra bilet.
  const student = await openUser(browser);
  await signIn(student, DEMO.student);
  await student.goto(`/etkinlikler/${eventId}-${slug}`);
  const studentMain = student.getByRole('main');
  await expect(studentMain.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await studentMain.getByRole('button', { name: tr.registration.start, exact: true }).click();
  await studentMain.getByRole('button', { name: tr.registration.submit, exact: true }).click();
  await expect(
    studentMain.getByRole('heading', { name: tr.registration.result.confirmed }),
  ).toBeVisible();
  await studentMain.getByRole('link', { name: tr.registration.viewRegistration }).click();
  await student.waitForURL(new RegExp(`/etkinliklerim/kayit/${UUID}$`));

  await student.goto(`${new URL(student.url()).pathname}/bilet`);
  const ticket = tr.myEvents.ticket;
  await expect(studentMain.getByRole('img', { name: ticket.qrLabel })).toBeVisible();
  await expect(studentMain.getByText(ticket.manualCode, { exact: true })).toBeVisible();
  await student.context().close();
});
