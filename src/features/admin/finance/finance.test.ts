import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { trIbanSchema } from '@/features/payees/iban';
import type {
  BankAccountAdminDTO,
  CollectionAccountDTO,
  IncomingTransferDetailDTO,
  InvoiceAdminDTO,
  PaymentDetailDTO,
  PayoutAdminDTO,
  RefundDTO,
  RefundRequestDetailDTO,
} from '@/lib/api/generated/model';
import { refundRequestDto } from '@/test/fixtures/refund-requests';
import { ADMIN_PATH, ADMIN_PATHS, isProtectedPath } from '@/lib/routes';

import { ADMIN_NAV, adminNavGroups, navHrefs } from '../nav';
import {
  bankAccountSteps,
  collectionAccountSteps,
  documentCanVerify,
  invoiceSteps,
  payoutSteps,
  receivableSteps,
  refundRequestSteps,
  refundSteps,
  transferSteps,
} from './four-eyes';
import { confidenceKey, dayParam, idParam, paidBeforeApproval } from './model';
import { FINANCE_NAV, FINANCE_SETTINGS_TABS } from './nav';
import {
  mapPage,
  toBankAccountAdminRow,
  toCollectionAccountView,
  toPaymentDetailView,
  toPayoutAdminView,
  toRefundRequestDetailView,
  toRefundView,
  toTransferDetailView,
} from './view';

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const THIRD = '0190a000-0000-7000-8000-0000000000a3';
const ID = '0190a000-0000-7000-8000-0000000000f1';
const FULL_IBAN = 'TR330006100519786457841326';
const OTHER_IBAN = 'TR320010009999901234567890';
const MASKED = 'TR33 **** **** **** **** 8413 26';
const OTHER_MASKED = 'TR32 **** **** **** **** 5678 90';

/** Rolün gördüğü öğe ve sekme anahtarları (`öğe` ya da `öğe.sekme`). */
function seen(roles: string[]) {
  const nav = adminNavGroups(roles, { groups: [FINANCE_NAV], footer: [] });
  return nav.groups.flatMap((g) =>
    g.items.flatMap((i) => [i.key, ...i.tabs.map((t) => `${i.key}.${t.key}`)]),
  );
}

describe('finans gezinmesi (ipucu, 03 §5; 07 §3.4)', () => {
  it('finans grubu 8 öğe; finans yöneticisi hepsini görür, ödenebilir kalemler yalnız onda', () => {
    expect(FINANCE_NAV.items.map((i) => i.key)).toEqual([
      'orders',
      'payments',
      'refunds',
      'payouts',
      'receivables',
      'invoices',
      'ledger',
      'parties',
    ]);
    expect(seen(['finance_admin'])).toEqual([
      'orders',
      'payments',
      'payments.payments',
      'payments.transfers',
      'refunds',
      'refunds.refunds',
      'refunds.refundRequests',
      'payouts',
      'payouts.payouts',
      'payouts.payables',
      'receivables',
      'invoices',
      'ledger',
      'parties',
      'parties.legalParties',
      'parties.financeOrgs',
    ]);
    expect(seen(['platform_admin'])).not.toContain('payouts.payables');
    expect(seen(['platform_admin'])).toContain('payouts.payouts');
  });

  it('destek yalnız siparişleri görür; moderatör/DPO/talent finans görmez', () => {
    expect(seen(['support'])).toEqual(['orders']);
    for (const role of ['moderator', 'dpo', 'talent_auditor']) expect(seen([role])).toEqual([]);
  });

  it('finans grubu ADMIN_NAV’da; hesaplar Ayarlar’da; yollar korumalı /admin/finans altında, kimlik yolda', () => {
    expect(ADMIN_NAV.groups).toContain(FINANCE_NAV);
    const settings = ADMIN_NAV.footer.find((i) => i.key === 'settings');
    expect(settings && 'tabs' in settings ? settings.tabs : []).toEqual(
      expect.arrayContaining([...FINANCE_SETTINGS_TABS]),
    );
    for (const href of [
      ...FINANCE_NAV.items.flatMap(navHrefs),
      ...FINANCE_SETTINGS_TABS.map((t) => t.href),
    ]) {
      expect(href.startsWith(`${ADMIN_PATH}/finans/`)).toBe(true);
      expect(isProtectedPath(href)).toBe(true);
    }
    expect(ADMIN_PATHS.finance.payee(ID, OTHER)).toBe(
      `/admin/finans/kuruluslar/${ID}/alacaklilar/${OTHER}`,
    );
    expect(ADMIN_PATHS.finance.transfer(ID)).toBe(`/admin/finans/gelen-havaleler/${ID}`);
    expect(ADMIN_PATHS.finance.refundRequest(ID)).toBe(`/admin/finans/iade-talepleri/${ID}`);
  });

  it('alıcı iade talepleri kuyruğu finans ve platform yöneticisinde (Q-29: karar ikisinde)', () => {
    expect(seen(['platform_admin'])).toContain('refunds.refundRequests');
    expect(seen(['finance_admin'])).toContain('refunds.refundRequests');
    expect(seen(['support'])).not.toContain('refunds.refundRequests');
  });
});

describe('dört göz: başlatanın onay düğmesi yok', () => {
  it('iade: talep eden yalnız geri çeker; onaylıyı herkes kaydeder, iptal/başarısızı başkası', () => {
    expect(refundSteps({ status: 'requested', requested_by: ME }, ME)).toEqual({
      steps: ['withdraw'],
      waiting: 'ownRequest',
    });
    expect(refundSteps({ status: 'requested', requested_by: OTHER }, ME)).toEqual({
      steps: ['approve', 'reject'],
    });
    expect(refundSteps({ status: 'approved', requested_by: ME }, ME)).toEqual({
      steps: ['complete'],
      waiting: 'secondEye',
    });
    expect(refundSteps({ status: 'approved', requested_by: OTHER }, ME).steps).toEqual([
      'complete',
      'cancel',
      'markFailed',
    ]);
    for (const status of ['completed', 'failed', 'rejected', 'cancelled', 'processing'] as const) {
      expect(refundSteps({ status, requested_by: OTHER }, ME).steps).toEqual([]);
    }
  });

  it('alıcının iade talebi (Q-29): talebi açan hiçbir adımı görmez; başkası inceler, kabul eder ya da reddeder', () => {
    expect(refundRequestSteps({ status: 'open', requested_by: ME }, ME)).toEqual({
      steps: [],
      waiting: 'ownBuyerRequest',
    });
    expect(refundRequestSteps({ status: 'in_review', requested_by: ME }, ME)).toEqual({
      steps: [],
      waiting: 'ownBuyerRequest',
    });
    expect(refundRequestSteps({ status: 'open', requested_by: OTHER }, ME)).toEqual({
      steps: ['review', 'accept', 'reject'],
    });
    expect(refundRequestSteps({ status: 'in_review', requested_by: OTHER }, ME)).toEqual({
      steps: ['accept', 'reject'],
    });
    // Kimlik alanı yoksa (personel görünümünde hep var) düğme gösterilir, karar Go'nun.
    expect(refundRequestSteps({ status: 'open' }, ME).steps).toEqual([
      'review',
      'accept',
      'reject',
    ]);
    for (const status of ['accepted', 'rejected', 'withdrawn'] as const) {
      expect(refundRequestSteps({ status, requested_by: OTHER }, ME)).toEqual({ steps: [] });
    }
  });

  it('hakediş: oluşturan onaylayamaz; onaylı hakedişte EFT kaydı', () => {
    expect(payoutSteps({ status: 'pending_approval', created_by: ME }, ME)).toEqual({
      steps: ['cancel'],
      waiting: 'ownRequest',
    });
    expect(payoutSteps({ status: 'pending_approval', created_by: OTHER }, ME).steps).toEqual([
      'approve',
      'cancel',
    ]);
    expect(payoutSteps({ status: 'approved', created_by: ME }, ME).steps).toEqual([
      'markPaid',
      'markFailed',
      'cancel',
    ]);
    expect(payoutSteps({ status: 'paid', created_by: OTHER }, ME).steps).toEqual([]);
  });

  it('havale iadesi: isteyen karar veremez; eşleşmemiş havalede eşleştirme var', () => {
    expect(transferSteps({ status: 'unmatched' }, ME).steps).toEqual([
      'match',
      'collect',
      'ignore',
      'requestReturn',
    ]);
    expect(transferSteps({ status: 'ignored' }, ME).steps).toEqual(['requestReturn']);
    expect(transferSteps({ status: 'return_requested', return: { requested_by: ME } }, ME)).toEqual(
      { steps: [], waiting: 'ownRequest' },
    );
    expect(
      transferSteps({ status: 'return_requested', return: { requested_by: OTHER } }, ME).steps,
    ).toEqual(['approveReturn', 'rejectReturn']);
    expect(transferSteps({ status: 'return_approved' }, ME).steps).toEqual(['markReturned']);
    expect(transferSteps({ status: 'matched' }, ME).steps).toEqual([]);
  });

  it('banka hesabı: başvuran 1. göz olamaz; 2. göz ne başvuran ne 1. göz', () => {
    const base = { submitted_by: OTHER, verified_by: undefined };
    expect(bankAccountSteps({ ...base, status: 'pending_verification' }, ME).steps).toEqual([
      'verify',
      'reject',
    ]);
    expect(
      bankAccountSteps({ ...base, status: 'pending_verification', submitted_by: ME }, ME),
    ).toEqual({ steps: ['reject'], waiting: 'ownRequest' });
    expect(
      bankAccountSteps({ status: 'pending_approval', submitted_by: OTHER, verified_by: ME }, ME),
    ).toEqual({ steps: ['reject'], waiting: 'ownVerification' });
    // Admin başvurusu: başvuran 1. gözdür.
    expect(
      bankAccountSteps(
        { status: 'pending_approval', submitted_by: ME, verified_by: undefined },
        ME,
      ),
    ).toEqual({ steps: ['reject'], waiting: 'ownRequest' });
    expect(
      bankAccountSteps({ status: 'pending_approval', submitted_by: OTHER, verified_by: THIRD }, ME)
        .steps,
    ).toEqual(['approve', 'reject']);
    expect(bankAccountSteps({ ...base, status: 'approved' }, ME).steps).toEqual(['revoke']);
    expect(bankAccountSteps({ ...base, status: 'superseded' }, ME).steps).toEqual([]);
  });

  it('banka hesabı: kanıtı yükleyen (BE-159 evidence_uploaded_by) doğrulayamaz ve onaylayamaz', () => {
    // Reddedilen kanıtı başvurandan başka biri yeniledi: o kişiye yalnız ret; başkalarına adımlar aynı.
    const replaced = { submitted_by: OTHER, evidence_uploaded_by: ME };
    expect(
      bankAccountSteps({ ...replaced, status: 'pending_verification', verified_by: undefined }, ME),
    ).toEqual({ steps: ['reject'], waiting: 'ownEvidence' });
    expect(
      bankAccountSteps({ ...replaced, status: 'pending_approval', verified_by: THIRD }, ME),
    ).toEqual({ steps: ['reject'], waiting: 'ownEvidence' });
    expect(
      bankAccountSteps({ ...replaced, status: 'pending_approval', verified_by: THIRD }, OTHER),
    ).toEqual({ steps: ['reject'], waiting: 'ownRequest' });
    expect(
      bankAccountSteps(
        {
          submitted_by: OTHER,
          evidence_uploaded_by: THIRD,
          status: 'pending_approval',
          verified_by: undefined,
        },
        ME,
      ).steps,
    ).toEqual(['approve', 'reject']);
    expect(
      toBankAccountAdminRow({ evidence_uploaded_by: ME } as BankAccountAdminDTO)
        .evidence_uploaded_by,
    ).toBe(ME);
  });

  it('tahsilat hesabı, alacak tahsilatı, fatura ve belge', () => {
    expect(
      collectionAccountSteps({ status: 'pending_approval', created_by: ME, is_default: false }, ME),
    ).toEqual({ steps: [], waiting: 'ownRequest' });
    expect(
      collectionAccountSteps(
        { status: 'pending_approval', created_by: OTHER, is_default: false },
        ME,
      ).steps,
    ).toEqual(['approve', 'reject']);
    expect(
      collectionAccountSteps({ status: 'active', created_by: ME, is_default: true }, ME).steps,
    ).toEqual(['retire']);
    expect(
      collectionAccountSteps({ status: 'active', created_by: ME, is_default: false }, ME).steps,
    ).toEqual(['makeDefault', 'retire']);
    expect(receivableSteps({ status: 'requested', requested_by: ME }, ME)).toEqual({
      steps: ['reject'],
      waiting: 'ownRequest',
    });
    expect(receivableSteps({ status: 'requested', requested_by: OTHER }, ME).steps).toEqual([
      'approve',
      'reject',
    ]);
    expect(receivableSteps({ status: 'collected', requested_by: OTHER }, ME).steps).toEqual([]);

    const invoice = (over: Partial<InvoiceAdminDTO>) =>
      ({
        status: 'planned',
        kind: 'service_sale',
        has_pdf: true,
        uploaded_by: OTHER,
        issuing_mode: 'seller_uploaded',
        ...over,
      }) as InvoiceAdminDTO;
    expect(invoiceSteps(invoice({}), ME).steps).toEqual(['verify', 'cancel']);
    expect(invoiceSteps(invoice({ uploaded_by: ME }), ME)).toEqual({
      steps: ['cancel'],
      waiting: 'ownRequest',
    });
    expect(
      invoiceSteps(
        invoice({ has_pdf: false, uploaded_by: undefined, issuing_mode: 'manual_upload' }),
        ME,
      ).steps,
    ).toEqual(['upload', 'cancel']);
    expect(
      invoiceSteps(invoice({ status: 'mismatch', issuing_mode: 'provider' }), ME).steps,
    ).toEqual(['cancel']);
    expect(invoiceSteps(invoice({ status: 'cancelled' }), ME).steps).toEqual([]);
    expect(invoiceSteps(invoice({ status: 'issued', kind: 'credit_note' }), ME).steps).toEqual([]);

    // BE-154b: reddedilmiş PDF yenilenir, doğrulanmaz; kesilmişte yenilenen PDF yeniden doğrulanır (yükleyen değil).
    expect(invoiceSteps(invoice({ pdf_file_state: 'rejected' }), ME).steps).toEqual([
      'replacePdf',
      'cancel',
    ]);
    expect(invoiceSteps(invoice({ pdf_file_state: 'pending' }), ME).steps).toEqual(['cancel']);
    expect(
      invoiceSteps(invoice({ status: 'issued', pdf_file_state: 'rejected' }), ME).steps,
    ).toEqual(['replacePdf', 'cancel']);
    expect(
      invoiceSteps(invoice({ status: 'issued', pdf_replaced_at: '2026-10-31T09:00:00Z' }), ME)
        .steps,
    ).toEqual(['reverify', 'cancel']);
    expect(
      invoiceSteps(
        invoice({ status: 'issued', pdf_replaced_at: '2026-10-31T09:00:00Z', uploaded_by: ME }),
        ME,
      ),
    ).toEqual({ steps: ['cancel'], waiting: 'ownRequest' });
    expect(
      invoiceSteps(
        invoice({
          status: 'issued',
          pdf_replaced_at: '2026-10-31T09:00:00Z',
          verified_at: '2026-10-31T10:00:00Z',
        }),
        ME,
      ).steps,
    ).toEqual(['cancel']);
    expect(
      invoiceSteps(invoice({ issuing_mode: 'provider', pdf_file_state: 'rejected' }), ME).steps,
    ).not.toContain('replacePdf');

    expect(documentCanVerify({ uploaded_by: ME }, ME)).toBe(false);
    expect(documentCanVerify({ uploaded_by: OTHER }, ME)).toBe(true);
    expect(documentCanVerify({ uploaded_by: OTHER, verified_at: '2026-10-26T08:00:00Z' }, ME)).toBe(
      false,
    );
  });
});

describe('IBAN: yanıtlarda ve görünüm modellerinde tam değer yok (BE-129)', () => {
  it('IBAN girdisi sadeleşir ve mod-97 ön denetiminden geçer', () => {
    const schema = trIbanSchema(z.string().max(42));
    expect(schema.parse(' tr33 0006 1005 1978-6457 8413 26 ')).toBe(FULL_IBAN);
    expect(schema.safeParse('TR340006100519786457841326').success).toBe(false);
  });

  const contains = (value: unknown, needle: string) => JSON.stringify(value).includes(needle);
  /** Go yanlışlıkla tam alanı yeniden döndürse bile izin listesi düşürür (sözleşmede artık yok). */
  const leaked = <T>(dto: T, extra: Record<string, unknown>) => ({ ...dto, ...extra }) as T;

  it('banka hesabı kuyruğu: Go’nun maskeli değeri aynen, kanıt kimliği düşer', () => {
    const dto = {
      bank_account_id: ID,
      payee_id: ID,
      org_id: ID,
      status: 'pending_approval',
      party_title: 'Örnek Vakfı',
      holder_name: 'Örnek Vakfı',
      holder_matches_title: true,
      bank_code: '00061',
      iban_masked: MASKED,
      evidence_file_id: ID,
      submitted_at: '2026-10-26T08:00:00Z',
      submitted_by: OTHER,
      submitted_by_admin: false,
      evidence_downloadable: false,
    } satisfies BankAccountAdminDTO;
    // Kanıt işareti (BE-258): taraf notu yalnız dosya temizken.
    for (const [state, downloadable, party] of [
      ['clean', false, true],
      ['clean', true, false],
      ['pending', false, false],
      ['rejected', false, false],
    ] as const) {
      const marked = { ...dto, evidence_file_state: state, evidence_downloadable: downloadable };
      expect(toBankAccountAdminRow(marked).evidencePartyOnly).toBe(party);
    }
    const row = toBankAccountAdminRow(leaked(dto, { iban: FULL_IBAN }));
    expect(row).not.toHaveProperty('iban');
    expect(row).not.toHaveProperty('evidence_file_id');
    expect(contains(row, FULL_IBAN)).toBe(false);
    expect(row.iban_masked).toBe(MASKED);
    expect(
      contains(
        mapPage(
          { items: [leaked(dto, { iban: FULL_IBAN })], next_cursor: 'c' },
          toBankAccountAdminRow,
        ),
        FULL_IBAN,
      ),
    ).toBe(false);
  });

  it('hakediş: maskeli IBAN aynen; kullanımdan kalkan dekont adresi okunmaz; dekont yalnız ödenmişte', () => {
    const dto = {
      payout_id: ID,
      payee_id: ID,
      org_id: ID,
      bank_account_id: ID,
      status: 'paid',
      amount: 108000000,
      currency: 'TRY',
      holder_snapshot: 'Örnek Vakfı',
      iban_masked: MASKED,
      created_at: '2026-10-20T08:00:00Z',
      created_by: OTHER,
      receipt_url: 'https://s3.koro.example/r.pdf?sig=x',
      receipt_url_expires_at: '2026-10-26T08:05:00Z',
    } satisfies PayoutAdminDTO;
    const view = toPayoutAdminView(leaked(dto, { iban_snapshot: FULL_IBAN }));
    expect(contains(view, FULL_IBAN)).toBe(false);
    expect(contains(view, 'sig=x')).toBe(false);
    expect(view.iban_masked).toBe(MASKED);
    expect(view.hasReceipt).toBe(true);
    expect(view.receiptPartyOnly).toBe(false);
    // Kaydın tarafı olan yönetici (BE-258): dekont temiz, işaret false.
    expect(
      toPayoutAdminView({ ...dto, receipt_file_state: 'clean', receipt_downloadable: false })
        .receiptPartyOnly,
    ).toBe(true);
    expect(toPayoutAdminView({ ...dto, status: 'approved' }).hasReceipt).toBe(false);
    expect(view.amount).toBe(108000000);
  });

  it('havale: gönderen ve iade hedefi Go’nun maskeli alanlarından; öneri yalnız gösterim alanları', () => {
    const dto = {
      transfer_id: ID,
      collection_account_id: ID,
      status: 'return_requested',
      amount: 50000,
      currency: 'TRY',
      value_date: '2026-10-25',
      description: 'KORO-ABC123',
      bank_reference: 'B-1',
      sender_iban_masked: MASKED,
      entered_by: OTHER,
      entry_method: 'manual',
      created_at: '2026-10-25T08:00:00Z',
      return: { requested_by: OTHER, target_iban_masked: OTHER_MASKED, reason: 'Yanlış hesap' },
      suggestions: [
        {
          order_id: ID,
          order_no: 'KORO-ABC123',
          order_status: 'awaiting_payment',
          amount_due_amount: 50000,
          match_confidence: 1,
        },
      ],
    } satisfies IncomingTransferDetailDTO;
    const view = toTransferDetailView(
      leaked(dto, {
        sender_iban: FULL_IBAN,
        return: leaked(dto.return, { target_iban: OTHER_IBAN }),
      }),
    );
    expect(contains(view, FULL_IBAN)).toBe(false);
    expect(contains(view, OTHER_IBAN)).toBe(false);
    expect(view.sender_iban_masked).toBe(MASKED);
    expect(view.return?.target_iban_masked).toBe(OTHER_MASKED);
    expect(view.suggestions).toEqual(dto.suggestions);
  });

  it('iade, ödeme ayrıntısı ve tahsilat hesabı', () => {
    const refund = {
      refund_id: ID,
      payment_id: ID,
      order_id: ID,
      status: 'requested',
      amount: 1000,
      currency: 'TRY',
      method: 'bank_eft',
      reason: 'overpayment',
      requested_at: '2026-10-26T08:00:00Z',
      requested_by: OTHER,
      target_iban_masked: MASKED,
    } satisfies RefundDTO;
    const refundView = toRefundView(leaked(refund, { target_iban: FULL_IBAN }));
    expect(contains(refundView, FULL_IBAN)).toBe(false);
    expect(refundView.target_iban_masked).toBe(MASKED);
    const payment = {
      payment_id: ID,
      order_id: ID,
      order_no: 'KORO-ABC123',
      org_id: ID,
      provider: 'bank_transfer',
      status: 'captured',
      amount: 1000,
      currency: 'TRY',
      refunded_amount: 0,
      created_at: '2026-10-26T08:00:00Z',
      splits: [],
      refunds: [leaked(refund, { target_iban: FULL_IBAN })],
    } satisfies PaymentDetailDTO;
    const paymentView = toPaymentDetailView(payment);
    expect(contains(paymentView, FULL_IBAN)).toBe(false);
    expect(paymentView.refunds[0]?.target_iban_masked).toBe(MASKED);
    const account = {
      account_id: ID,
      label: 'Ana hesap',
      legal_party_id: ID,
      holder_name: 'Koro',
      bank_name: 'Örnek Bank',
      iban_masked: MASKED,
      status: 'active',
      is_default: true,
      created_at: '2026-10-26T08:00:00Z',
      created_by: OTHER,
    } satisfies CollectionAccountDTO;
    const view = toCollectionAccountView(leaked(account, { iban: FULL_IBAN }));
    expect(view).not.toHaveProperty('iban');
    expect(contains(view, FULL_IBAN)).toBe(false);
    expect(view.iban_masked).toBe(MASKED);
  });

  it('alıcının iade talebi: hedef Go’nun maskeli değeri; para bağlamı Go’nun tutarları; açılan iade maskeli', () => {
    const refund = {
      refund_id: ID,
      payment_id: ID,
      order_id: ID,
      status: 'requested',
      amount: 125050,
      currency: 'TRY',
      reason: 'not_fulfilled',
      method: 'bank_eft',
      requested_at: '2026-10-26T08:00:00Z',
      requested_by: ME,
      target_iban_masked: MASKED,
    } satisfies RefundDTO;
    const dto = {
      ...refundRequestDto({ target_iban_masked: MASKED, reviewed_by: OTHER, refund_id: ID }),
      line_refundable_amount: 50000,
      payments: [{ payment_id: ID, available_amount: 200000 }],
      refund: leaked(refund, { target_iban: FULL_IBAN }),
    } satisfies RefundRequestDetailDTO;
    const view = toRefundRequestDetailView(
      leaked(dto, { target_iban: FULL_IBAN, explanation_raw: 'x' }),
    );
    expect(contains(view, FULL_IBAN)).toBe(false);
    expect(view).not.toHaveProperty('target_iban');
    expect(view).not.toHaveProperty('explanation_raw');
    expect(view.target_iban_masked).toBe(MASKED);
    expect(view.refund?.target_iban_masked).toBe(MASKED);
    expect(view.line_refundable_amount).toBe(50000);
    expect(view.payments).toEqual([{ payment_id: ID, available_amount: 200000 }]);
    expect(view.reviewed_by).toBe(OTHER);
    expect(toRefundRequestDetailView({ ...dto, refund: undefined }).refund).toBeUndefined();
  });
});

describe('gösterim kuralları', () => {
  it('eşleştirme uyumu yalnız sözleşmenin dört değerine çevrilir', () => {
    expect(confidenceKey(1)).toBe('exact');
    expect(confidenceKey(0.7)).toBe('partial');
    expect(confidenceKey(0.5)).toBe('overpayment');
    expect(confidenceKey(0)).toBe('notDue');
    expect(confidenceKey(0.9)).toBe('unknown');
  });

  it('erken EFT: çıkış zamanı ikinci onaydan önceyse (BE-092)', () => {
    const approved = '2026-10-26T10:00:00Z';
    expect(paidBeforeApproval('2026-10-26T09:59:00Z', approved)).toBe(true);
    expect(paidBeforeApproval(approved, approved)).toBe(false);
    expect(paidBeforeApproval('2026-10-26T10:01:00Z', approved)).toBe(false);
    expect(paidBeforeApproval(undefined, approved)).toBe(false);
    expect(paidBeforeApproval('2026-10-26T09:00:00Z', undefined)).toBe(false);
  });

  it('adres süzgeçleri yalnız kimlik ve gün', () => {
    expect(idParam({ siparis: ID }, 'siparis')).toBe(ID);
    expect(idParam({ siparis: 'KORO-ABC123' }, 'siparis')).toBeUndefined();
    expect(idParam({ siparis: [ID, OTHER] }, 'siparis')).toBe(ID);
    expect(dayParam({ baslangic: '2026-10-01' }, 'baslangic')).toBe('2026-10-01');
    expect(dayParam({ baslangic: '2026-13-45' }, 'baslangic')).toBeUndefined();
    expect(dayParam({ baslangic: '01.10.2026' }, 'baslangic')).toBeUndefined();
  });
});
