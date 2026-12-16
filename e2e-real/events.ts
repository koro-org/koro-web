import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { UUID } from './commerce';
import { fmt, localDateTime } from './data';
import { expect } from './test';

/** Etkinliğin başlık + adres adı: koşuya özgü verilir (Go adres adını kulüp içinde tekil ister). */
export type EventName = { title: string; slug: string };

/**
 * Kulüp yöneticisi yayımlı etkinlik açar (WEB-055 03'ten; WEB-071 kapı testi de kullanır): taslak (`createEvent`) → boş
 * kayıt formunun ilk sürümü (`publishEventForm`; kayıtlı etkinlik yayımlı form ister) → yayımla (`publishEvent`). 21 gün
 * sonra başlar. `checkin`: kapıda giriş kontrolü (`checkin_enabled`, varsayılan kapalı). Döner: etkinlik kimliği.
 */
export async function publishClubEvent(
  page: Page,
  orgId: string,
  { title, slug, checkin = false }: EventName & { checkin?: boolean },
): Promise<string> {
  const form = tr.eventsManage.form;
  await page.goto(`/kulup/${orgId}/etkinlikler/yeni`);
  const main = page.getByRole('main');
  await main.getByLabel(form.title, { exact: true }).fill(title);
  await main.getByLabel(form.slug, { exact: true }).fill(slug);
  await main.getByLabel(form.summary, { exact: true }).fill('Uçtan uca testin etkinliği.');
  await main.getByLabel(form.startsAt, { exact: true }).fill(localDateTime(21, 10));
  await main.getByLabel(form.endsAt, { exact: true }).fill(localDateTime(21, 12));
  await main.getByLabel(form.locationName, { exact: true }).fill('Kongre Merkezi');
  await main.getByLabel(form.city, { exact: true }).fill('İstanbul');
  if (checkin) await main.getByLabel(form.checkin, { exact: true }).check();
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
  return eventId;
}

/**
 * Öğrenci public etkinlik sayfasındaki oturumlu delikten (`RegistrationAction` → `registerForEvent`) kaydolur. Boş formlu
 * etkinlik içindir. WEB-109: "Kayıt ol" S1 kayıt penceresini (`KoroSheet`, Radix portalı: `main` dışında) açar; form ve
 * "Kaydın tamam." sonucu orada. Döner: kaydın bilet ve kayıt sayfasının yolu (`/biletler/<kimlik>`).
 */
export async function registerForEvent(
  student: Page,
  eventId: string,
  { title, slug }: EventName,
): Promise<string> {
  await student.goto(`/etkinlikler/${eventId}-${slug}`);
  const main = student.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await main.getByRole('button', { name: tr.registration.start, exact: true }).click();
  const sheet = student.getByRole('dialog', { name: tr.registration.sheetTitle });
  await sheet.getByRole('button', { name: tr.registration.submit, exact: true }).click();
  const done = tr.registration.done;
  await expect(sheet.getByRole('heading', { name: done.confirmedTitle })).toBeVisible();
  await sheet.getByRole('link', { name: done.showTicket, exact: true }).click();
  await student.waitForURL(new RegExp(`/biletler/${UUID}$`));
  return new URL(student.url()).pathname;
}
