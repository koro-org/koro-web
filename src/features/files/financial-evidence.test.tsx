// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import type { ReactElement } from 'react';
import { beforeAll, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  ReplacePaymentEvidence,
  ReplaceRefundReceipt,
  ReplaceTransferReceipt,
  ReplaceTransferReturnReceipt,
} from '@/features/admin/finance/components/evidence-replace';
import { ReplaceInvoicePdf } from '@/features/invoices/components/invoice-actions';
import { canReplaceInvoicePdf, invoicePdfReplaceable } from '@/features/invoices/model';
import { LegalPartyDetails } from '@/features/legal-parties/components/legal-party-details';
import { BankAccountList } from '@/features/payees/components/bank-accounts';
import { type BankAccountRow, toBankAccountRow } from '@/features/payees/view';
import { ReplaceRefundRequestEvidence } from '@/features/refund-requests/components/refund-request-actions';
import {
  toBuyerRefundRequestView,
  toRefundRequestRow,
  toSellerRefundRequestView,
} from '@/features/refund-requests/model';
import { getReplaceInvoicePdfMockHandler } from '@/lib/api/generated/endpoints/billing/billing.msw';
import {
  getReplaceLegalPartyDocumentFileMockHandler,
  getReplacePayeeBankAccountEvidenceMockHandler,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import {
  getAdminReplaceIncomingTransferReceiptMockHandler,
  getAdminReplaceIncomingTransferReturnReceiptMockHandler,
  getAdminReplacePaymentEvidenceMockHandler,
  getAdminReplaceRefundReceiptMockHandler,
  getReplaceRefundRequestEvidenceMockHandler,
} from '@/lib/api/generated/endpoints/payments/payments.msw';
import type {
  BankAccountAdminDTO,
  BankAccountDTO,
  DocumentDTO,
  IncomingTransferDTO,
  InvoiceAdminDTO,
  InvoiceDTO,
  LegalPartyDTO,
  PaymentDetailDTO,
  PaymentDTO,
  ReceivableCollectionDTO,
  RefundDTO,
  RefundRequestDTO,
  TransferReturnDTO,
} from '@/lib/api/generated/model';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import type { EvidenceFileState } from './evidence';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.refresh.mockReset());

const ORG = '0190a000-0000-7000-8000-00000000c001';
const ID = '0190a000-0000-7000-8000-0000000000e1';
const ID2 = '0190a000-0000-7000-8000-0000000000e2';

type Seen = { path: string; key: string | null };

/**
 * Yenileme akışı (BE-154b, WEB-042): düğme formu açar, dosya (+ varsa kanıt) girilir, gönderilir; veri yenilenir ve form
 * kapanır. Gövde, yol, anahtar ve yükleme isteği kaydedilir.
 */
async function replaceFlow({
  ui,
  handler,
  button,
  file,
  fill,
}: {
  ui: ReactElement;
  handler: (resolver: HttpResponseResolver) => Parameters<typeof server.use>[0];
  button: string;
  file: string;
  fill?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>;
}) {
  const api = uploadHandlers();
  const sent = recorder();
  const seen: Seen[] = [];
  server.use(
    http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
    ...api.handlers,
    handler(async (info) => {
      await sent.record(info);
      seen.push({
        path: new URL(info.request.url).pathname,
        key: info.request.headers.get('idempotency-key'),
      });
      return HttpResponse.json({});
    }),
  );
  renderWithProviders(ui);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: button }));
  await user.upload(screen.getByLabelText(file), pdf('yeni.pdf'));
  await fill?.(user);
  await user.click(screen.getByRole('button', { name: button }));
  await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
  // `onSuccess` önce formu kapatır (`ToggleSection` durumu), sonra `router.refresh()` çağırır; React kapanışı ayrı bir
  // turda işler. Yenileme görüldüğü an form hâlâ DOM'da olabilir (yük altında WEB-191): kapanışı da bekle.
  await waitFor(() => expect(screen.queryByLabelText(file)).toBeNull());
  return { create: api.create.bodies, bodies: sent.bodies, seen };
}

describe('BE-154b kanıt türleri: sözleşme alanları', () => {
  it('*_file_state alanları ortak türe uyar', () => {
    type S<T> = NonNullable<T>;
    expectTypeOf<S<IncomingTransferDTO['receipt_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<TransferReturnDTO['receipt_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      S<ReceivableCollectionDTO['receipt_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<PaymentDTO['evidence_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<PaymentDetailDTO['evidence_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<RefundDTO['receipt_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<RefundRequestDTO['evidence_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<DocumentDTO['file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<BankAccountDTO['evidence_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      S<BankAccountAdminDTO['evidence_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<InvoiceDTO['pdf_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<S<InvoiceAdminDTO['pdf_file_state']>>().toEqualTypeOf<EvidenceFileState>();
  });

  it('görünüm modelleri durumu taşır (izin listesi)', () => {
    const request = {
      refund_request_id: ID,
      evidence_file_state: 'rejected',
      has_evidence: true,
    } as RefundRequestDTO;
    expect(toBuyerRefundRequestView(request).evidence_file_state).toBe('rejected');
    expect(toSellerRefundRequestView(request).evidence_file_state).toBe('rejected');
    expect(toRefundRequestRow(request).evidence_file_state).toBe('rejected');
    expect(
      toBankAccountRow({ bank_account_id: ID, evidence_file_state: 'pending' } as BankAccountDTO)
        .evidence_file_state,
    ).toBe('pending');
  });
});

describe('finans: ödeme kanıtlarının yenilenmesi', () => {
  it('havale dekontu: transfer_receipt kendi dosyası → replace-receipt', async () => {
    const r = await replaceFlow({
      ui: <ReplaceTransferReceipt transferId={ID} />,
      handler: (resolver) => getAdminReplaceIncomingTransferReceiptMockHandler(resolver as never),
      button: 'Dekontu yeniden yükle',
      file: 'Yeni dekont',
    });
    expect(r.create).toEqual([expect.objectContaining({ purpose: 'transfer_receipt' })]);
    expect(r.create[0]).not.toHaveProperty('org_id');
    expect(r.bodies).toEqual([{ receipt_file_id: FILE_ID }]);
    expect(r.seen[0]).toEqual({
      path: `/api/v1/admin/incoming-transfers/${ID}/replace-receipt`,
      key: expect.any(String),
    });
  });

  it('havale iadesinin dekontu: refund_receipt + yeniden doğrulama (TOTP) gövdede', async () => {
    const r = await replaceFlow({
      ui: <ReplaceTransferReturnReceipt transferId={ID} reauth="totp" />,
      handler: (resolver) =>
        getAdminReplaceIncomingTransferReturnReceiptMockHandler(resolver as never),
      button: 'İade dekontunu yeniden yükle',
      file: 'Yeni iade dekontu',
      fill: (user) => user.type(screen.getByLabelText('Doğrulama kodu'), '123456'),
    });
    expect(r.create).toEqual([expect.objectContaining({ purpose: 'refund_receipt' })]);
    expect(r.bodies).toEqual([{ receipt_file_id: FILE_ID, reauth: { totp_code: '123456' } }]);
    expect(r.seen[0]!.path).toBe(`/api/v1/admin/incoming-transfers/${ID}/replace-return-receipt`);
  });

  it('doğrudan ödemenin kanıtı ve iade dekontu kendi uçlarına', async () => {
    const payment = await replaceFlow({
      ui: <ReplacePaymentEvidence paymentId={ID} />,
      handler: (resolver) => getAdminReplacePaymentEvidenceMockHandler(resolver as never),
      button: 'Dekontu yeniden yükle',
      file: 'Yeni dekont',
    });
    expect(payment.bodies).toEqual([{ evidence_file_id: FILE_ID }]);
    expect(payment.seen[0]!.path).toBe(`/api/v1/admin/payments/${ID}/replace-evidence`);
  });

  it('tamamlanmış iadenin dekontu: replace-receipt', async () => {
    const refund = await replaceFlow({
      ui: <ReplaceRefundReceipt refundId={ID2} />,
      handler: (resolver) => getAdminReplaceRefundReceiptMockHandler(resolver as never),
      button: 'İade dekontunu yeniden yükle',
      file: 'Yeni iade dekontu',
    });
    expect(refund.bodies).toEqual([{ receipt_file_id: FILE_ID }]);
    expect(refund.seen[0]!.path).toBe(`/api/v1/admin/refunds/${ID2}/replace-receipt`);
  });
});

describe('iade talebi kanıtı (alıcı şirket)', () => {
  it('şirket adına refund_request_evidence → replace-evidence', async () => {
    const r = await replaceFlow({
      ui: <ReplaceRefundRequestEvidence refundRequestId={ID} orgId={ORG} />,
      handler: (resolver) => getReplaceRefundRequestEvidenceMockHandler(resolver as never),
      button: 'Kanıtı yeniden yükle',
      file: 'Yeni kanıt',
    });
    expect(r.create).toEqual([
      expect.objectContaining({ purpose: 'refund_request_evidence', org_id: ORG }),
    ]);
    expect(r.bodies).toEqual([{ evidence_file_id: FILE_ID }]);
    expect(r.seen[0]!.path).toBe(`/api/v1/refund-requests/${ID}/replace-evidence`);
  });

  it('409 payments.invalid_state çevrili ileti (karara bağlanmış talep)', async () => {
    const api = uploadHandlers();
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      http.delete('*/api/v1/files/:fileId', () => new HttpResponse(null, { status: 204 })),
      problem('post', '/api/v1/refund-requests/:id/replace-evidence', {
        status: 409,
        code: 'payments.invalid_state',
      }),
    );
    renderWithProviders(<ReplaceRefundRequestEvidence refundRequestId={ID} orgId={ORG} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    await user.upload(screen.getByLabelText('Yeni kanıt'), pdf());
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('bu durumdayken');
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});

describe('hukuki taraf belgesi', () => {
  const party = (file_state: EvidenceFileState): LegalPartyDTO =>
    ({
      party_id: ID,
      kind: 'payee',
      legal_type: 'foundation',
      status: 'verified',
      title: 'Örnek Vakfı',
      vat_status: 'vat_exempt',
      created_at: '2026-10-01T09:00:00Z',
      updated_at: '2026-10-01T09:00:00Z',
      documents: [
        {
          document_id: ID2,
          kind: 'tax_certificate',
          uploaded_at: '2026-10-02T09:00:00Z',
          file_state,
        },
      ],
    }) as LegalPartyDTO;

  it('okur: rozet, indirme yok, finansın yeniden doğrulayacağı söylenir', () => {
    renderWithProviders(
      <LegalPartyDetails orgId={ORG} party={party('rejected')} canUpload={false} />,
    );
    expect(screen.getByText('Belge dosyası reddedildi (güvenlik taraması).')).toBeTruthy();
    expect(screen.getByText(/finans ekibi yeniden doğrulayacak/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Belgeyi indir' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Belgeyi yeniden yükle' })).toBeNull();
  });

  it('belge ekleyebilen panel: org adına party_document → replace-file', async () => {
    const r = await replaceFlow({
      ui: <LegalPartyDetails orgId={ORG} party={party('rejected')} canUpload />,
      handler: (resolver) => getReplaceLegalPartyDocumentFileMockHandler(resolver as never),
      button: 'Belgeyi yeniden yükle',
      file: 'Yeni belge dosyası',
    });
    expect(r.create).toEqual([expect.objectContaining({ purpose: 'party_document', org_id: ORG })]);
    expect(r.bodies).toEqual([{ file_id: FILE_ID }]);
    expect(r.seen[0]!.path).toBe(
      `/api/v1/orgs/${ORG}/legal-parties/${ID}/documents/${ID2}/replace-file`,
    );
  });
});

describe('banka hesabı kanıtı', () => {
  const account = (over: Partial<BankAccountRow>): BankAccountRow => ({
    bank_account_id: ID2,
    status: 'pending_approval',
    holder_name: 'Örnek Vakfı',
    iban_masked: 'TR33 **** **** **** **** 8413 26',
    submitted_at: '2026-10-20T09:00:00Z',
    evidence_file_state: 'rejected',
    ...over,
  });
  const replace = { orgId: ORG, payeeId: ID, reauth: 'password' as const };

  it('onaylı hesap: rozet, yeniden başvurulacağı söylenir; yenileme yok', () => {
    renderWithProviders(
      <BankAccountList accounts={[account({ status: 'approved' })]} replace={replace} />,
    );
    expect(screen.getByText('Banka hesabı kanıtı reddedildi (güvenlik taraması).')).toBeTruthy();
    expect(screen.getByText(/Onaylı hesap için yeniden başvurulur/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kanıtı yeniden yükle' })).toBeNull();
  });

  it('temiz kanıtta liste bir şey çizmez; taranmamışta not', () => {
    const { container, unmount } = renderWithProviders(
      <BankAccountList accounts={[account({ evidence_file_state: 'clean' })]} />,
    );
    expect(container.textContent).not.toMatch(/kanıt|tarama/i);
    unmount();
    renderWithProviders(
      <BankAccountList accounts={[account({ evidence_file_state: 'pending' })]} />,
    );
    expect(screen.getByText(/güvenlik taramasında/)).toBeTruthy();
  });

  it('bekleyen hesap: org adına kanıt + parola → replace-evidence (yolda org, alacaklı, hesap)', async () => {
    const r = await replaceFlow({
      ui: <BankAccountList accounts={[account({})]} replace={replace} />,
      handler: (resolver) => getReplacePayeeBankAccountEvidenceMockHandler(resolver as never),
      button: 'Kanıtı yeniden yükle',
      file: 'Yeni kanıt',
      fill: (user) => user.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola-1'),
    });
    expect(screen.queryByText(/doğrulayamaz ya da onaylayamaz/)).toBeNull();
    expect(r.create).toEqual([
      expect.objectContaining({ purpose: 'bank_account_evidence', org_id: ORG }),
    ]);
    expect(r.bodies).toEqual([
      { evidence_file_id: FILE_ID, reauth: { password: 'gizli-parola-1' } },
    ]);
    expect(r.seen[0]!.path).toBe(
      `/api/v1/orgs/${ORG}/payees/${ID}/bank-accounts/${ID2}/replace-evidence`,
    );
  });
});

describe('fatura PDF’i', () => {
  const invoice = (over: Partial<InvoiceDTO>) =>
    ({
      status: 'issued',
      has_pdf: true,
      issuing_mode: 'seller_uploaded',
      issuer_org_id: ORG,
      pdf_file_state: 'rejected',
      ...over,
    }) as InvoiceDTO;

  it('yenilenebilirlik: yüklenmiş PDF, bekleyen ya da kesilmiş; düzenleyen org', () => {
    expect(canReplaceInvoicePdf(invoice({}), ORG)).toBe(true);
    expect(canReplaceInvoicePdf(invoice({ status: 'planned' }), ORG)).toBe(true);
    expect(canReplaceInvoicePdf(invoice({}), ID)).toBe(false);
    expect(canReplaceInvoicePdf(invoice({ pdf_file_state: 'clean' }), ORG)).toBe(false);
    expect(canReplaceInvoicePdf(invoice({ status: 'cancelled' }), ORG)).toBe(false);
    expect(canReplaceInvoicePdf(invoice({ status: 'mismatch' }), ORG)).toBe(false);
    expect(invoicePdfReplaceable(invoice({ issuing_mode: 'manual_upload' }))).toBe(true);
    expect(invoicePdfReplaceable(invoice({ issuing_mode: 'provider' }))).toBe(false);
    expect(invoicePdfReplaceable(invoice({ issuing_mode: 'koro_on_behalf' }))).toBe(false);
  });

  it('düzenleyen org adına invoice_pdf → replace-pdf; finans kendi dosyasıyla', async () => {
    const org = await replaceFlow({
      ui: <ReplaceInvoicePdf invoiceId={ID} orgId={ORG} />,
      handler: (resolver) => getReplaceInvoicePdfMockHandler(resolver as never),
      button: 'PDF’i yeniden yükle',
      file: 'Yeni fatura PDF’i',
    });
    expect(org.create).toEqual([expect.objectContaining({ purpose: 'invoice_pdf', org_id: ORG })]);
    expect(org.bodies).toEqual([{ pdf_file_id: FILE_ID }]);
    expect(org.seen[0]!.path).toBe(`/api/v1/invoices/${ID}/replace-pdf`);
  });

  it('finans: org kimliksiz yükleme', async () => {
    const fin = await replaceFlow({
      ui: <ReplaceInvoicePdf invoiceId={ID} />,
      handler: (resolver) => getReplaceInvoicePdfMockHandler(resolver as never),
      button: 'PDF’i yeniden yükle',
      file: 'Yeni fatura PDF’i',
    });
    expect(fin.create[0]).not.toHaveProperty('org_id');
  });
});
