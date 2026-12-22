// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { actionKey, ActionName } from './action-name';

/**
 * Sözleşmedeki bütün işlem kodları (`x-koro-action`). Go'nun işlem ucu olmayan kayıtları (zamanlanmış iş, modül içi
 * yazım: `events.event.complete`, `terms.accepted` …) sözleşmede yok; onların eksik adını bu test yakalayamaz.
 */
const contractActions = [
  ...new Set(
    [
      ...readFileSync(join(process.cwd(), 'api/openapi.yaml'), 'utf8').matchAll(
        /^ +x-koro-action: (\S+)$/gm,
      ),
    ].map((match) => match[1]!),
  ),
];

describe('işlem adları (WEB-212)', () => {
  it('sözleşmedeki her işlem kodunun Türkçe ve İngilizce adı var', () => {
    expect(contractActions.length).toBeGreaterThan(300);
    const missing = (names: Record<string, string>) =>
      contractActions.filter((action) => !names[actionKey(action)]?.trim());
    expect(missing(tr.audit.actions), 'messages/tr.json audit.actions').toEqual([]);
    expect(missing(en.audit.actions), 'messages/en.json audit.actions').toEqual([]);
  });

  it('iki kod aynı anahtara ya da aynı ada düşmez', () => {
    expect(new Set(contractActions.map(actionKey)).size).toBe(contractActions.length);
    for (const names of [tr.audit.actions, en.audit.actions]) {
      const values = Object.values(names);
      expect(values.filter((name, i) => values.indexOf(name) !== i)).toEqual([]);
    }
  });

  it('okunur ad ve ikincil ham kod; kod nokta ve alt çizgiden sonra bölünebilir', () => {
    const { container } = renderWithProviders(<ActionName action="events.club_event.list_own" />);
    expect(screen.getByText('Üye olunan kulüplerin etkinliklerini görüntüleme')).toBeTruthy();
    const code = container.querySelector('code')!;
    expect(code.textContent).toBe('events.club_event.list_own');
    expect(code.innerHTML).toBe('events.<wbr>club_<wbr>event.<wbr>list_<wbr>own');
  });

  it('sözlükte olmayan kod ham hâliyle, bir kez görünür', () => {
    const { container } = renderWithProviders(<ActionName action="future.unknown_thing" />);
    expect(container.textContent).toBe('future.unknown_thing');
  });
});
