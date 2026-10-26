import { describe, expect, it } from 'vitest';

import type { BankAccountDTO, PayeeDTO } from '@/lib/api/generated/model';

import { compactIban, isValidTrIban } from './iban';
import { hasPendingAccount, toBankAccountRow, toPayeeView } from './view';

const FULL_IBAN = 'TR330006100519786457841326';

describe('IBAN ön denetimi', () => {
  it('boşluk/tire atılır, büyük harfe çevrilir', () => {
    expect(compactIban(' tr33 0006 1005 1978-6457 8413 26 ')).toBe(FULL_IBAN);
  });

  it('TR + 24 rakam ve mod-97', () => {
    expect(isValidTrIban(FULL_IBAN)).toBe(true);
    expect(isValidTrIban('TR320010009999901234567890')).toBe(true);
    // Denetim basamağı yanlış
    expect(isValidTrIban('TR340006100519786457841326')).toBe(false);
    expect(isValidTrIban('TR760001200945200058000003')).toBe(false);
    // Ülke, uzunluk, karakter
    expect(isValidTrIban('DE89370400440532013000')).toBe(false);
    expect(isValidTrIban('TR33000610051978645784132')).toBe(false);
    expect(isValidTrIban('TR3300061005197864578413261')).toBe(false);
    expect(isValidTrIban('TR33000610051978645784132A')).toBe(false);
    expect(isValidTrIban('')).toBe(false);
  });
});

describe('banka hesabı ve alacaklı görünümü: tam IBAN yok', () => {
  // Go tam IBAN'ı hiçbir yanıtta döndürmez (BE-129); dönse bile izin listesi düşürür.
  const account = {
    bank_account_id: '0190a000-0000-7000-8000-0000000000a1',
    bank_code: '00061',
    bank_name: 'Örnek Bank',
    holder_name: 'Örnek Üniversitesi Vakfı',
    iban: FULL_IBAN,
    iban_masked: 'TR33 **** **** **** **** 1326',
    payee_id: '0190a000-0000-7000-8000-0000000000ba',
    status: 'pending_approval',
    submitted_at: '2026-10-20T09:00:00Z',
  } satisfies BankAccountDTO & { iban: string };

  it('satır yalnız izinli alanları taşır', () => {
    const row = toBankAccountRow(account);
    expect(JSON.stringify(row)).not.toContain(FULL_IBAN);
    expect(row).not.toHaveProperty('iban');
    expect(row).not.toHaveProperty('bank_code');
    expect(row.iban_masked).toBe('TR33 **** **** **** **** 1326');
  });

  it('bekleyen başvuru (dört göz akışında) form ipucu', () => {
    expect(hasPendingAccount([{ status: 'pending_verification' }])).toBe(true);
    expect(hasPendingAccount([{ status: 'pending_approval' }, { status: 'approved' }])).toBe(true);
    expect(hasPendingAccount([{ status: 'approved' }, { status: 'rejected' }])).toBe(false);
    expect(hasPendingAccount([])).toBe(false);
  });

  it('alacaklı görünümü onaylı hesabın yalnız maskeli değerini taşır', () => {
    const payee: PayeeDTO = {
      payee_id: '0190a000-0000-7000-8000-0000000000ba',
      org_id: '0190a000-0000-7000-8000-00000000c001',
      created_at: '2026-10-01T09:00:00Z',
      updated_at: '2026-10-01T09:00:00Z',
      valid_from: '2026-10-01T09:00:00Z',
      invoicing_capability: 'can_issue',
      is_default: true,
      payout_method: 'bank_eft',
      status: 'active',
      university_protocol_ref: 'PROT-2026-1',
      legal_party: {
        party_id: '0190a000-0000-7000-8000-00000000004a',
        title: 'Örnek Üniversitesi Vakfı',
        legal_type: 'foundation',
        status: 'verified',
      },
      approved_account: {
        bank_account_id: account.bank_account_id,
        iban_masked: account.iban_masked,
        bank_name: 'Örnek Bank',
      },
    };
    const view = toPayeeView(payee);
    expect(view.account).toEqual({
      iban_masked: account.iban_masked,
      bank_name: 'Örnek Bank',
      approved_at: undefined,
    });
    expect(view.title).toBe('Örnek Üniversitesi Vakfı');
    expect(view).not.toHaveProperty('university_protocol_ref');
  });
});
