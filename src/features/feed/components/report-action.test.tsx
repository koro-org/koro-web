// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { created, problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { REPORT_REASONS } from '../report';
import { ReportAction } from './report-action';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const POST = '0192f0a4-2222-7000-8000-000000000002';
const ORG = '0192f0a4-1111-7000-8000-000000000001';

async function openPostReport() {
  const user = userEvent.setup();
  renderWithProviders(<ReportAction target={{ target_type: 'post', target_id: POST }} />);
  await user.click(screen.getByRole('button', { name: 'Şikâyet et' }));
  await screen.findByRole('radiogroup'); // alanlar açılınca iner (WEB-213)
  return user;
}

// Form açılınca iner (WEB-213): ilk açan test, modülün derlenmesini `findBy` süresinden harcamasın.
beforeAll(async () => {
  await import('./report-fields');
});

describe('ReportAction', () => {
  it('gerekçe kodları sözleşmeden; her birinin tr/en metni var', () => {
    expect(REPORT_REASONS).toEqual([
      'spam',
      'harassment',
      'hate',
      'sexual',
      'scam_or_misleading_job',
      'copyright',
      'privacy',
      'other',
    ]);
    for (const reason of REPORT_REASONS) {
      expect(tr.feed.report.reasons[reason]).toBeTruthy();
      expect(en.feed.report.reasons[reason]).toBeTruthy();
    }
  });

  it('gönderi şikâyeti: gövde hedef + gerekçe + açıklama; yeni şikâyet duyurulur', async () => {
    const rec = recorder();
    server.use(
      created('/api/v1/reports', async (info) => {
        await rec.record(info);
        return { report_id: 'r1' };
      }),
    );
    const user = await openPostReport();
    expect(screen.getByText(/şikâyet edenin kim olduğunu öğrenmez/)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Nefret söylemi' }));
    await user.type(screen.getByRole('textbox', { name: /Açıklama/ }), 'Bir gruba hakaret');
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect((await screen.findByRole('status')).textContent).toBe(tr.feed.report.created);
    expect(rec.bodies).toEqual([
      { target_type: 'post', target_id: POST, reason: 'hate', details: 'Bir gruba hakaret' },
    ]);
  });

  it('boş açıklama gönderilmez; aynı hedefe açık şikâyet (200) "zaten" olarak duyurulur', async () => {
    const rec = recorder();
    server.use(
      http.post('*/api/v1/reports', async (info) => {
        await rec.record(info);
        return HttpResponse.json({ report_id: 'r1' }, { status: 200 });
      }),
    );
    const user = await openPostReport();
    await user.click(screen.getByRole('radio', { name: 'İstenmeyen içerik (spam)' }));
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect((await screen.findByRole('status')).textContent).toBe(tr.feed.report.existing);
    expect(rec.bodies).toEqual([{ target_type: 'post', target_id: POST, reason: 'spam' }]);
  });

  it('gerekçesiz gönderim: istek yok, alan hatası', async () => {
    let calls = 0;
    server.use(
      created('/api/v1/reports', () => {
        calls++;
        return { report_id: 'r1' };
      }),
    );
    const user = await openPostReport();
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Şikâyet nedeni');
    expect(calls).toBe(0);
  });

  it('görünmeyen hedef (404): okur dilinde "artık görüntülenemiyor"', async () => {
    server.use(problem('post', '/api/v1/reports', { status: 404, code: 'not_found' }));
    const user = await openPostReport();
    await user.click(screen.getByRole('radio', { name: 'Diğer' }));
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(tr.readerErrors.not_found);
  });

  it('hız sınırı (429): genel metin', async () => {
    server.use(problem('post', '/api/v1/reports', { status: 429, code: 'rate_limited' }));
    const user = await openPostReport();
    await user.click(screen.getByRole('radio', { name: 'Diğer' }));
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(tr.errors.rate_limited);
  });

  it('açılınca odak başlıkta, alanlar inmeden de vazgeçilir', () => {
    renderWithProviders(<ReportAction target={{ target_type: 'post', target_id: POST }} />);
    // `fireEvent` eş zamanlı: `userEvent` beklerken alanlar iner.
    fireEvent.click(screen.getByRole('button', { name: 'Şikâyet et' }));
    expect(document.activeElement?.textContent).toBe('Şikâyet et');
    expect(document.activeElement?.tagName).toBe('P');
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Şikâyet et' }));
  });

  it('vazgeç: istek yok, odak düğmeye döner', async () => {
    const user = await openPostReport();
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Şikâyet et' }));
  });

  it('kuruluş şikâyeti: hedef org, kuruluşa özgü metin', async () => {
    const rec = recorder();
    server.use(
      created('/api/v1/reports', async (info) => {
        await rec.record(info);
        return { report_id: 'r1' };
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<ReportAction target={{ target_type: 'org', target_id: ORG }} />);
    await user.click(screen.getByRole('button', { name: 'Kuruluşu şikâyet et' }));
    expect(screen.getByText(tr.feed.report.anonymityOrg)).toBeTruthy();
    await user.click(
      await screen.findByRole('radio', { name: 'Dolandırıcılık ya da yanıltıcı iş ilanı' }),
    );
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(rec.bodies).toEqual([
      { target_type: 'org', target_id: ORG, reason: 'scam_or_misleading_job' },
    ]);
  });
});
