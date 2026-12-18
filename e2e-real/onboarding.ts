import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import type { ClubCardDTO, ClubCardList } from '@/lib/api/generated/model';

import { validVkn } from './data';
import { api } from './session';
import { expect } from './test';

/**
 * Başvuru akışlarının ortak adımları (WEB-071): şirket başvurusu (04, 14), belgeyle doğrulanan öğrenci (15, 16) ve seed'in
 * sahiplenilmemiş kulübü.
 */

/**
 * Oturumdaki hesap `/sirket/yeni`'den `createCompany` gönderir. BE-165'ten beri vergi kimliği (VKN ya da şahıs şirketi
 * için TCKN) + vergi dairesi zorunlu; form göndermezse Go 422 `orgs.tax_id_required` döner. Vergi alanları WEB-054'ün
 * `TaxIdFields`'ı (`company.taxId`); tür radyosunun varsayılanı VKN. Go başvurudan sonra hesabın oturumlarını kapatır.
 * Döner: başvurudaki VKN.
 */
export async function applyForCompany(page: Page, name: string): Promise<string> {
  await page.goto('/sirket/yeni');
  const main = page.getByRole('main');
  const create = tr.company.create;
  const details = tr.company.details;
  const taxId = tr.company.taxId;
  const vkn = validVkn();
  await main.getByLabel(create.name, { exact: true }).fill(name);
  // Aramalı seçici (WEB-129): liste Go'nun kataloğu (`listCompanySectors`); açılan kutu `main`'in dışındadır.
  await main.getByRole('combobox', { name: details.sector, exact: true }).click();
  await page.getByRole('option', { name: 'Bilişim ve yazılım', exact: true }).click();
  await main.getByLabel(details.size, { exact: true }).selectOption('11-50');
  await main.getByLabel(taxId.taxNo, { exact: true }).fill(vkn);
  await main.getByLabel(taxId.taxOffice, { exact: true }).fill('Kadıköy');
  await main.getByRole('button', { name: create.submit, exact: true }).click();
  await expect(main.getByRole('heading', { name: create.done.title })).toBeVisible();
  return vkn;
}

/** 15'in öğrencisinin `registerAccount` etiketi; 16 aynı hesapla kulüp sahiplenir. */
export const DOCUMENT_STUDENT = 'belge';

/** Seed'in tek sahiplenilmemiş kulübü (üçüncü üniversitede, hassas değil; `db/seed/build.go`). */
export async function unclaimedClub(page: Page): Promise<ClubCardDTO> {
  const { items } = await api<ClubCardList>(page, 'GET', '/api/v1/clubs?claimed=false&limit=100');
  const club = items[0];
  if (!club) throw new Error('Sahiplenilmemiş demo kulübü yok (taze yığın gerekir)');
  return club;
}
