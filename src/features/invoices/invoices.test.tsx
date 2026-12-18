// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDownloadInvoicePdfMockHandler,
  getUploadInvoiceMockHandler,
} from '@/lib/api/generated/endpoints/billing/billing.msw';
import type { InvoiceDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CompanyInvoiceTable } from './components/company-invoices';
import { InvoicePdfDownload, InvoiceUploadForm } from './components/invoice-actions';
import { InvoiceDetails, InvoicePdfReplacedNote } from './components/invoice-details';
import { awaitsReverification, canUploadInvoice, invoiceBelongsTo } from './model';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

const ORG = '0190a000-0000-7000-8000-00000000c001';
const OTHER = '0190a000-0000-7000-8000-00000000c002';
const INVOICE = '0190a000-0000-7000-8000-00000000006a';

const invoice = (over: Partial<InvoiceDTO> = {}): InvoiceDTO => ({
  invoice_id: INVOICE,
  kind: 'service_sale',
  status: 'planned',
  issuing_mode: 'seller_uploaded',
  trigger: 'on_fulfillment',
  document_type: 'unknown',
  currency: 'TRY',
  has_pdf: false,
  issuer_org_id: ORG,
  issuer_party_id: '0190a000-0000-7000-8000-00000000004a',
  issuer_snapshot: { title: 'Örnek Üniversitesi Vakfı', tax_no: '******7890' },
  recipient_party_id: '0190a000-0000-7000-8000-00000000004b',
  recipient_snapshot: { title: 'Örnek Teknoloji A.Ş.', tax_office: 'Kozyatağı' },
  net_amount: 1000000,
  vat_amount: 200000,
  vat_withheld_amount: 0,
  total_amount: 1200000,
  payable_amount: 1200000,
  created_at: '2026-11-15T09:00:00Z',
  updated_at: '2026-11-15T09:00:00Z',
  ...over,
});

describe('faturalar', () => {
  it('belge yükleme ipucu: satıcının kestiği, bu org’un, belgesiz planlı ya da uyuşmayan fatura', () => {
    expect(canUploadInvoice(invoice(), ORG)).toBe(true);
    expect(canUploadInvoice(invoice({ status: 'mismatch', has_pdf: true }), ORG)).toBe(true);
    expect(canUploadInvoice(invoice({ has_pdf: true }), ORG)).toBe(false);
    expect(canUploadInvoice(invoice({ status: 'issued', has_pdf: true }), ORG)).toBe(false);
    expect(canUploadInvoice(invoice({ issuing_mode: 'manual_upload' }), ORG)).toBe(false);
    expect(canUploadInvoice(invoice(), OTHER)).toBe(false);
  });

  it('adres tutarlılığı: düzenleyen ya da alan bu org', () => {
    expect(invoiceBelongsTo(invoice(), ORG)).toBe(true);
    expect(invoiceBelongsTo(invoice({ issuer_org_id: OTHER, recipient_org_id: ORG }), ORG)).toBe(
      true,
    );
    expect(invoiceBelongsTo(invoice({ issuer_org_id: OTHER }), ORG)).toBe(false);
    expect(invoiceBelongsTo(invoice({ issuer_org_id: undefined }), ORG)).toBe(true);
  });

  it('yenilenen PDF (BE-159 verified_at): doğrulanana dek yeniden doğrulama bekliyor', () => {
    const replaced = {
      status: 'issued' as const,
      has_pdf: true,
      pdf_replaced_at: '2026-11-16T09:00:00Z',
    };
    expect(awaitsReverification(invoice(replaced))).toBe(true);
    expect(
      awaitsReverification(invoice({ ...replaced, verified_at: '2026-11-17T09:00:00Z' })),
    ).toBe(false);
    expect(awaitsReverification(invoice({ status: 'issued', has_pdf: true }))).toBe(false);

    const { unmount } = renderWithProviders(<InvoicePdfReplacedNote invoice={invoice(replaced)} />);
    expect(screen.getByRole('status').textContent).toContain('yeniden doğrulaması bekleniyor');
    unmount();
    renderWithProviders(
      <InvoicePdfReplacedNote
        invoice={invoice({ ...replaced, verified_at: '2026-11-17T09:00:00Z' })}
      />,
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.body.textContent).toContain('yeni dosyayı doğruladı');
  });

  it('PDF yenilenmemiş faturada not yok', () => {
    const { container } = renderWithProviders(
      <InvoicePdfReplacedNote invoice={invoice({ status: 'issued', has_pdf: true })} />,
    );
    expect(container.textContent).toBe('');
  });

  it('ayrıntı Go’nun tutarlarını biçimler; sıfır tevkifat yok', () => {
    renderWithProviders(<InvoiceDetails invoice={invoice()} />);
    const text = document.body.textContent ?? '';
    for (const amount of ['₺10.000,00', '₺2.000,00', '₺12.000,00']) expect(text).toContain(amount);
    expect(text).not.toContain('KDV tevkifatı');
    expect(text).toContain('******7890');
  });

  it('belge yükleme: PDF org adına, gövde numara/tarih/tür + dosya', async () => {
    const api = uploadHandlers();
    const uploaded = recorder();
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getUploadInvoiceMockHandler(async (info) => {
        await uploaded.record(info);
        return invoice({ has_pdf: true, invoice_no: 'VKF2026000123' });
      }),
    );
    renderWithProviders(<InvoiceUploadForm orgId={ORG} invoiceId={INVOICE} />);
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Fatura dosyası'), pdf('fatura.pdf'));
    await user.type(screen.getByLabelText('Fatura numarası'), 'VKF2026000123');
    await user.type(screen.getByLabelText('Fatura tarihi'), '2026-11-21');
    await user.click(screen.getByRole('radio', { name: 'e-Fatura' }));
    await user.click(screen.getByRole('button', { name: 'Belgeyi yükle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'invoice_pdf', org_id: ORG }),
    ]);
    expect(uploaded.bodies).toEqual([
      {
        invoice_no: 'VKF2026000123',
        issue_date: '2026-11-21',
        document_type: 'e_fatura',
        pdf_file_id: FILE_ID,
      },
    ]);
  });

  it('PDF yalnız tıklanınca, önbelleksiz', async () => {
    const url = 'https://s3.koro.example/invoices/i1.pdf?X-Amz-Signature=i';
    server.use(getDownloadInvoicePdfMockHandler({ url, expires_at: '2026-11-21T09:05:00Z' }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<InvoicePdfDownload invoiceId={INVOICE} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Faturayı indir' }));
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(url));
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('kaydın tarafı olan personele 403: iki indirme düğmesinde de taraf notu (BE-254)', async () => {
    server.use(
      problem('get', `/api/v1/invoices/${INVOICE}/pdf`, { status: 403, code: 'forbidden' }),
    );
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<InvoicePdfDownload invoiceId={INVOICE} />);
    await user.click(screen.getByRole('button', { name: 'Faturayı indir' }));
    expect((await screen.findByRole('alert')).textContent).toBe(tr.partyErrors.forbidden);
    unmount();
    renderWithProviders(
      <CompanyInvoiceTable
        orgId={ORG}
        filter={{}}
        first={{ items: [invoice({ status: 'issued', has_pdf: true, invoice_no: 'A-1' })] }}
        clearHref="/"
      />,
    );
    await user.click(screen.getAllByRole('button', { name: /A-1/ })[0]!);
    expect((await screen.findAllByRole('alert'))[0]!.textContent).toBe(tr.partyErrors.forbidden);
    expect(hardNavigate).not.toHaveBeenCalled();
  });
});
