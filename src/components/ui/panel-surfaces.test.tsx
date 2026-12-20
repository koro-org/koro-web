// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { FiltreBos } from '@/components/koro/panel/sayfa';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { SectionCard } from './card';
import { CardList, CardListItem } from './card-list';
import { EmptyState } from './empty-state';
import { fieldClasses } from './field';
import { LinkList } from './link-row';
import { Stat, StatGrid } from './stat';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

// jsdom Tailwind'i derlemez. Kapsamı sınamak için panel kurallarının gerçek seçicilerini DOM'a uygula.
const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
const rules = new Map(
  Array.from(
    css.matchAll(/\[data-density='panel'\]\s+\[data-slot='(section-card|card-list)'\][^{}]*/g),
    ([selector, slot]) => [slot, selector.trim()] as const,
  ),
);

describe('Panelin iç içe çerçeveleri (WEB-164)', () => {
  it('yalnız paneldeki özetleri açar, tekil işlemi ve siteyi korur', () => {
    const table = (
      <SectionCard aria-label="Katılım">
        <table>
          <caption>Oturumlar</caption>
        </table>
      </SectionCard>
    );
    const { container } = renderWithProviders(
      <>
        <main data-density="panel">
          {table}
          <SectionCard aria-label="Liste">
            <CardList>
              <CardListItem>Oturum</CardListItem>
            </CardList>
          </SectionCard>
          <SectionCard aria-label="Durum">
            <button type="button">İptal et</button>
          </SectionCard>
          <SectionCard aria-label="Kapı">
            <StatGrid>
              <Stat label="Girenler" value="18" hint="Son sayım" />
            </StatGrid>
          </SectionCard>
        </main>
        {table}
      </>,
    );
    const unframed = container.querySelectorAll(rules.get('section-card')!);
    const labels = [...unframed].map((node) => node.getAttribute('aria-label'));
    expect(labels).toEqual(['Katılım', 'Liste', 'Kapı']);
    const panel = within(screen.getByRole('main'));
    expect(panel.getByRole('term').textContent).toBe('Girenler');
    const values = panel.getAllByRole('definition').map((n) => n.textContent);
    expect(values).toEqual(['18', 'Son sayım']);
  });

  it('art arda gelen moderasyon ve sonuçlandırma formlarını ayrı kartlarda tutar', () => {
    const actions = ['Gönderiyi incele', 'Şikâyeti sonuçlandır'];
    renderWithProviders(
      <main data-density="panel">
        {actions.map((action, index) => (
          <SectionCard key={action} aria-labelledby={`karar-${index}`}>
            <h2 id={`karar-${index}`}>{action}</h2>
            {index === 0 && <table aria-label="İçerik özeti" />}
            <form>
              <fieldset className={fieldClasses.fieldset}>
                <legend className={fieldClasses.legend}>Karar</legend>
                <label>
                  <input type="radio" defaultChecked className={fieldClasses.choiceInput} />
                  Onayla
                </label>
              </fieldset>
              <button type="submit">{action}</button>
            </form>
          </SectionCard>
        ))}
      </main>,
    );
    for (const name of actions) {
      const card = screen.getByRole('region', { name });
      expect(card.classList.contains('border')).toBe(true);
      expect(card.matches(rules.get('section-card')!)).toBe(false);
      const group = within(card).getByRole('group', { name: 'Karar' });
      const choice = within(group).getByRole('radio', { checked: true });
      const submit = within(card).getByRole('button', { name });
      expect(choice.closest('form')).toBe(submit.closest('form'));
    }
  });

  it('yalnız tek sütunlu, birden fazla özetin yer aldığı panel listesini satırlara ayırır', () => {
    const rows = (
      <>
        <CardListItem>Bir</CardListItem>
        <CardListItem>İki</CardListItem>
      </>
    );
    const { container } = renderWithProviders(
      <>
        <div data-density="panel">
          <CardList aria-label="Özetler">{rows}</CardList>
          <CardList columns={2}>{rows}</CardList>
          <CardList>
            <CardListItem>Tek kayıt</CardListItem>
          </CardList>
          <CardList>
            {rows}
            <CardListItem>
              <button type="button" aria-pressed="true">
                Seçili
              </button>
            </CardListItem>
          </CardList>
        </div>
        <CardList>{rows}</CardList>
      </>,
    );
    const matched = container.querySelectorAll(rules.get('card-list')!);
    const summaries = screen.getByRole('list', { name: 'Özetler' });
    expect([...matched]).toEqual(within(summaries).getAllByRole('listitem'));
    expect(screen.getByRole('button', { pressed: true })).toBeTruthy();
  });

  it('boş durumda işareti ve tek sıfırlama bağlantısını korur, klavye sırası değişmez', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <main data-density="panel">
        <EmptyState title="Kayıt yok." kind="start" />
        <FiltreBos title="Sonuç yok." clearHref="/siparisler" />
        <LinkList>
          <li>
            <a href="#gecmis">Geçmiş</a>
          </li>
        </LinkList>
      </main>,
    );
    expect(container.querySelectorAll('[data-slot="uc-ses"][aria-hidden="true"]')).toHaveLength(2);
    const reset = screen.getByRole('link', { name: tr.koro.panelSayfa.clearFilters });
    expect(reset.getAttribute('href')).toBe('/siparisler');
    await user.tab();
    expect(document.activeElement).toBe(reset);
    await user.tab();
    expect(document.activeElement).toBe(within(screen.getByRole('list')).getByRole('link'));
  });
});
