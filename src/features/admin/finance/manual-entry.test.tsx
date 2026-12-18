// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { BankAccountForm } from '@/features/payees/components/bank-account-form';
import {
  getCompleteUploadMockHandler,
  getCreateUploadMockHandler,
  getDeleteMyFileMockHandler,
} from '@/lib/api/generated/endpoints/files/files.msw';
import type { LegalPartyDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { ensureWebCrypto, pdf, UPLOAD_URL } from '@/test/files';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CreateCollectionAccountForm } from './collection-accounts/components/collection-accounts';
import { PartyEditor } from './legal-parties/components/party-editor';
import { DirectPaymentConfirmation } from './orders/components/order-admin-actions';
import { TransferEntry } from './transfers/components/transfer-entry';

/**
 * Elle kayıt formları (WEB-137): istek Go'da işlenir, yanıt yolda kaybolur. Yeniden deneme aynı dosya ve aynı
 * `Idempotency-Key` ile gider; Go ilk yanıtı verir, kayıt ikinci kez oluşmaz ve "zaten var" hatası görünmez.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeAll(ensureWebCrypto);

const ID = '0190a000-0000-7000-8000-0000000000f1';
const ME = '0190a000-0000-7000-8000-0000000000a1';
const IBAN = 'TR330006100519786457841326';
const F = tr.admin.finance;

type Body = Record<string, unknown>;

/**
 * Go taklidi: anahtar ilk kez görülürse kayıt oluşur (ikinci kayıt 409 `conflict`), aynı anahtar ilk yanıtı alır.
 * İlk yanıt kaybolur.
 */
function backend(path: string, response: Body, conflict: string) {
  const sent: { key: string | null; body: Body }[] = [];
  const records = new Set<string | null>();
  const deleted: string[] = [];
  let uploads = 0;
  server.use(
    http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
    getCreateUploadMockHandler(() => ({
      file_id: `dosya-${++uploads}`,
      upload_url: UPLOAD_URL,
      upload_headers: {},
      expires_at: '2026-10-25T10:10:00Z',
    })),
    getCompleteUploadMockHandler(({ params }) => ({
      file_id: String(params.fileId),
      status: 'active',
      scan_status: 'clean',
    })),
    getDeleteMyFileMockHandler(({ params }) => void deleted.push(String(params.fileId))),
    http.post(`*${path}`, async ({ request }) => {
      const key = request.headers.get('Idempotency-Key');
      sent.push({ key, body: (await request.json()) as Body });
      if (records.size > 0 && (key === null || !records.has(key))) {
        return HttpResponse.json(
          { title: 'Conflict', status: 409, code: conflict },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }
      records.add(key);
      return sent.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(response, { status: 201 });
    }),
  );
  return { sent, deleted, uploads: () => uploads };
}

/** Gönder, kaybolan yanıtın hatasını bekle, `before` ile düzelt, yeniden gönder. */
async function sendTwice(
  user: UserEvent,
  sent: readonly unknown[],
  button: string,
  before?: () => Promise<void>,
) {
  const submit = () => screen.getAllByRole('button', { name: button }).at(-1)!;
  await user.click(submit());
  await screen.findByRole('alert');
  expect(sent).toHaveLength(1);
  await before?.();
  await user.click(submit());
  await vi.waitFor(() => expect(sent).toHaveLength(2));
}

function expectReplay(api: ReturnType<typeof backend>, files: number) {
  expect(api.sent[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,}$/);
  expect(api.sent[1]!.key).toBe(api.sent[0]!.key);
  expect(api.uploads()).toBe(files);
  expect(api.deleted).toEqual([]);
}

describe('havaleyi elle kaydetme', () => {
  const L = F.transfers.entry;
  const fill = async (user: UserEvent) => {
    await user.type(screen.getByLabelText(L.valueDate), '2026-10-25');
    await user.type(screen.getByLabelText(L.amount), '1250,50');
    await user.type(screen.getByLabelText(L.bankReference), 'B-1');
    await user.type(screen.getByLabelText(L.description), 'Odeme KORO-ABC123');
    await user.type(screen.getByLabelText(L.senderIban), IBAN);
  };
  const open = () => {
    const api = backend(
      '/api/v1/admin/incoming-transfers',
      { transfer_id: ID },
      'payments.duplicate_bank_reference',
    );
    renderWithProviders(<TransferEntry accounts={[{ account_id: ID, label: 'Ana hesap' }]} />);
    return api;
  };

  it('dekontlu: yanıt kaybolunca yeniden deneme ilk yanıtı alır, "bu referans var" hatası değil', async () => {
    const api = open();
    const user = userEvent.setup();
    await fill(user);
    await user.upload(screen.getByLabelText(L.receipt), pdf('dekont.pdf'));
    await sendTwice(user, api.sent, L.create);
    expect(await screen.findByRole('link', { name: L.createdLink })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expectReplay(api, 1);
    expect(api.sent[1]!.body).toEqual(api.sent[0]!.body);
    expect(api.sent[0]!.body).toMatchObject({
      amount: 125050,
      sender_iban: IBAN,
      receipt_file_id: 'dosya-1',
    });
  });

  it('dekontsuz: içerik değişince yeni anahtar ve Go’nun 409’u; aynı gövde yinelenince anahtar korunur', async () => {
    const api = open();
    const user = userEvent.setup();
    await fill(user);
    await sendTwice(user, api.sent, L.create, async () => {
      await user.type(screen.getByLabelText(L.description), ' ek');
    });
    expect(api.sent[1]!.key).not.toBe(api.sent[0]!.key);
    await vi.waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        tr.errors.payments.duplicate_bank_reference,
      ),
    );
    expect(screen.queryByRole('link', { name: L.createdLink })).toBeNull();
    await user.click(screen.getByRole('button', { name: L.create }));
    await vi.waitFor(() => expect(api.sent).toHaveLength(3));
    expect(api.sent[2]!.key).toBe(api.sent[1]!.key);
    expect(api.uploads()).toBe(0);
  });
});

it('hukuki taraf belgesi: yanıt kaybolunca belge ikinci kez eklenmez', async () => {
  const api = backend(`/api/v1/admin/legal-parties/${ID}/documents`, { document_id: ID }, 'x');
  const party = {
    party_id: ID,
    kind: 'platform',
    status: 'verified',
    title: 'Örnek Vakfı',
    documents: [],
  } as unknown as LegalPartyDTO;
  renderWithProviders(<PartyEditor party={party} me={ME} roles={['finance_admin']} />);
  const L = F.legalParties.documents;
  const user = userEvent.setup();
  await user.upload(screen.getByLabelText(L.file), pdf('belge.pdf'));
  await sendTwice(user, api.sent, L.upload);
  expect(await screen.findByText(L.uploadedNotice)).toBeTruthy();
  expectReplay(api, 1);
  expect(api.sent[1]!.body).toEqual({ file_id: 'dosya-1', kind: 'tax_certificate' });
});

it('doğrudan ödeme teyidi: aynı dekont, aynı anahtar', async () => {
  const api = backend(
    '/api/v1/admin/payments/direct-confirmations',
    { order: { paid: true } },
    'orders.invalid_state',
  );
  renderWithProviders(<DirectPaymentConfirmation orderId={ID} />);
  const L = F.orders.direct;
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: L.action }));
  await user.click(screen.getByLabelText(F.common.ack));
  await user.type(screen.getByLabelText(L.orderNo), 'KR7Q2M9TXA');
  await user.upload(screen.getByLabelText(L.evidence), pdf('dekont.pdf'));
  await sendTwice(user, api.sent, L.action);
  expect(await screen.findByText(L.donePaid)).toBeTruthy();
  expectReplay(api, 1);
});

describe('IBAN’lı hesap kayıtları: yeni doğrulama kodu aynı anahtarı taşır', () => {
  const newCode = (user: UserEvent) => async () => {
    const code = screen.getByLabelText('Doğrulama kodu');
    await user.clear(code);
    await user.type(code, '654321');
  };
  const expectCodes = (api: ReturnType<typeof backend>) =>
    expect(api.sent.map((s) => s.body.reauth)).toEqual([
      { totp_code: '123456' },
      { totp_code: '654321' },
    ]);

  it('tahsilat hesabı', async () => {
    const api = backend(
      '/api/v1/admin/collection-accounts',
      { account_id: ID },
      'payments.iban_in_use',
    );
    renderWithProviders(<CreateCollectionAccountForm platformPartyId={ID} reauth="totp" />);
    const L = F.collectionAccounts.create;
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(L.label), 'Ana hesap');
    await user.type(screen.getByLabelText(L.holder), 'Koro');
    await user.type(screen.getByLabelText(L.bank), 'Örnek Banka');
    await user.type(screen.getByLabelText(L.iban), IBAN);
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await sendTwice(user, api.sent, L.submit, newCode(user));
    expect(await screen.findByText(L.created)).toBeTruthy();
    expectReplay(api, 0);
    expectCodes(api);
    expect(api.sent[0]!.body).toMatchObject({ iban: IBAN, legal_party_id: ID });
  });

  it.each([
    ['yönetim', 'admin', `/api/v1/admin/payees/${ID}/bank-accounts`],
    ['kuruluş (WEB-138)', 'org', `/api/v1/orgs/${ID}/payees/${ID}/bank-accounts`],
  ] as const)(
    'banka hesabı başvurusu, %s: kanıt da yeniden yüklenmez',
    async (_, surface, path) => {
      const api = backend(
        path,
        { bank_account_id: ID, iban_masked: 'TR33 **** 1326' },
        'parties.bank_account_pending',
      );
      renderWithProviders(
        <BankAccountForm orgId={ID} payeeId={ID} reauth="totp" pending={false} surface={surface} />,
      );
      const L = tr.payees.form;
      const user = userEvent.setup();
      await user.type(screen.getByLabelText(L.holderName), 'Örnek Vakfı');
      await user.type(screen.getByLabelText(L.iban), IBAN);
      await user.upload(screen.getByLabelText(L.evidence), pdf('hesap.pdf'));
      await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
      await sendTwice(user, api.sent, L.submit, newCode(user));
      expect(await screen.findByText(L.submittedTitle)).toBeTruthy();
      expectReplay(api, 1);
      expectCodes(api);
    },
  );
});
