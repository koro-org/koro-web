// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getSubmitPayeeBankAccountMockHandler } from '@/lib/api/generated/endpoints/parties/parties.msw';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { BankAccountForm } from './bank-account-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.refresh.mockReset());

const ORG = '0190a000-0000-7000-8000-00000000c001';
const PAYEE = '0190a000-0000-7000-8000-0000000000ba';
const IBAN = 'TR330006100519786457841326';
const MASKED = 'TR33 **** **** **** **** 1326';

function storage() {
  const puts: string[] = [];
  return {
    puts,
    handler: http.put(UPLOAD_URL.split('?')[0]!, ({ request }) => {
      puts.push(request.url);
      return new HttpResponse(null, { status: 200 });
    }),
  };
}

async function fill(iban: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Hesap sahibi'), 'Örnek Üniversitesi Vakfı');
  await user.type(screen.getByLabelText('IBAN'), iban);
  await user.upload(screen.getByLabelText('Hesap kanıtı'), pdf('hesap-ozeti.pdf'));
  await user.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola');
  await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
  return user;
}

describe('banka hesabı başvurusu', () => {
  it('IBAN biçim/denetim hatası istemcide durur; yükleme ve başvuru isteği gitmez', async () => {
    const api = uploadHandlers();
    const submitted = recorder();
    server.use(
      ...api.handlers,
      getSubmitPayeeBankAccountMockHandler(async (info) => {
        await submitted.record(info);
        throw new Error('istek gitmemeli');
      }),
    );
    renderWithProviders(
      <BankAccountForm orgId={ORG} payeeId={PAYEE} reauth="password" pending={false} />,
    );
    await fill('TR34 0006 1005 1978 6457 8413 26');
    expect((await screen.findByRole('alert')).textContent).toContain('denetim basamakları hatalı');
    expect(api.create.bodies).toEqual([]);
    expect(submitted.bodies).toEqual([]);
  });

  it('kanıt org adına yüklenir, gövde sade IBAN + kanıt + yeniden doğrulama; sonra yalnız maskeli değer', async () => {
    const api = uploadHandlers();
    const put = storage();
    const submitted = recorder();
    const keys: (string | null)[] = [];
    server.use(
      put.handler,
      ...api.handlers,
      getSubmitPayeeBankAccountMockHandler(async (info) => {
        await submitted.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return {
          bank_account_id: '0190a000-0000-7000-8000-0000000000a1',
          bank_code: '00061',
          holder_name: 'Örnek Üniversitesi Vakfı',
          // Go hiçbir yanıtta tam IBAN döndürmez (BE-129); döndürse bile gösterilmez.
          iban: IBAN,
          iban_masked: MASKED,
          payee_id: PAYEE,
          status: 'pending_verification',
          submitted_at: '2026-10-26T09:00:00Z',
        };
      }),
    );
    renderWithProviders(
      <BankAccountForm orgId={ORG} payeeId={PAYEE} reauth="password" pending={false} />,
    );
    await fill('tr33 0006 1005 1978 6457 8413 26');
    expect(await screen.findByText('Başvurun alındı')).toBeTruthy();
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'bank_account_evidence', org_id: ORG }),
    ]);
    expect(put.puts).toEqual([UPLOAD_URL]);
    expect(submitted.bodies).toEqual([
      {
        holder_name: 'Örnek Üniversitesi Vakfı',
        iban: IBAN,
        evidence_file_id: FILE_ID,
        reauth: { password: 'gizli-parola' },
      },
    ]);
    // Gövdenin kopyasını tutan anahtar yok.
    expect(keys).toEqual([null]);
    expect(screen.getByText(new RegExp(MASKED.replace(/\*/g, '\\*')))).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(IBAN);
    expect(document.body.innerHTML).not.toContain('gizli-parola');
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
  });

  it('bekleyen başvuru: Go’nun 409’u anlamlı iletiyle; MFA’lı hesapta TOTP alanı', async () => {
    const api = uploadHandlers();
    const put = storage();
    server.use(
      put.handler,
      ...api.handlers,
      http.delete('*/api/v1/files/:fileId', () => new HttpResponse(null, { status: 204 })),
      problem('post', '/api/v1/orgs/:orgId/payees/:payeeId/bank-accounts', {
        status: 409,
        code: 'parties.bank_account_pending',
      }),
    );
    renderWithProviders(
      <BankAccountForm orgId={ORG} payeeId={PAYEE} reauth="totp" pending={false} />,
    );
    const user = userEvent.setup();
    expect(screen.queryByLabelText('Mevcut parolan')).toBeNull();
    await user.type(screen.getByLabelText('Hesap sahibi'), 'Örnek Üniversitesi Vakfı');
    await user.type(screen.getByLabelText('IBAN'), IBAN);
    await user.upload(screen.getByLabelText('Hesap kanıtı'), pdf());
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Başvuruyu gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain('incelemede bekleyen');
  });

  it('bekleyen başvuru varken form yerine not', () => {
    renderWithProviders(<BankAccountForm orgId={ORG} payeeId={PAYEE} reauth="password" pending />);
    expect(screen.queryByLabelText('IBAN')).toBeNull();
    expect(screen.getByText(/Bekleyen bir başvuru var/)).toBeTruthy();
  });
});
