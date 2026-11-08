// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SKIP_FOCUS_ATTR, SkipLink, isDisplayed, visibleMain } from './skip-link';

afterEach(() => cleanup());

/**
 * Next Cache Components istemci geçişinde önceki sayfayı `<Activity mode="hidden">` ile DOM'da tutar: gizli ağacın
 * kök düğümüne satır içi `display: none` gelir, `main#main` yinelenir. Burada gizli kopya bilerek **önde**: Next'in
 * bugünkü sırası (etkin dal önce) değişse de hedef görünür `main` olmalı.
 */
function page({ hiddenFirst = true }: { hiddenFirst?: boolean } = {}) {
  const hidden = (
    <div key="hidden" style={{ display: 'none' }}>
      <main id="main" data-testid="hidden-main">
        <h1>Önceki sayfa</h1>
      </main>
    </div>
  );
  const visible = (
    <div key="visible">
      <main id="main" data-testid="visible-main">
        <h1>Şimdiki sayfa</h1>
        <button type="button">İlk düğme</button>
      </main>
    </div>
  );
  return (
    <>
      <SkipLink>İçeriğe geç</SkipLink>
      {hiddenFirst ? [hidden, visible] : [visible, hidden]}
    </>
  );
}

const link = () => screen.getByRole('link', { name: 'İçeriğe geç' });

describe('SkipLink ("İçeriğe geç", WEB-087)', () => {
  it('JS öncesi/yedek hedef düz #main', () => {
    render(page());
    expect(link().getAttribute('href')).toBe('#main');
  });

  it('gizli kopya önde olsa da odağı görünür main’e taşır; geçici tabindex odak çıkınca kalkar', () => {
    render(page());
    const visible = screen.getByTestId('visible-main');
    const hidden = screen.getByTestId('hidden-main');
    expect(document.getElementById('main')).toBe(hidden); // kimlikle çözümleme gizliyi bulurdu

    const notPrevented = fireEvent.click(link());
    expect(notPrevented).toBe(false); // yerel #main atlaması yerine görünür main
    expect(document.activeElement).toBe(visible);
    expect(visible.getAttribute('tabindex')).toBe('-1');
    expect(visible.hasAttribute(SKIP_FOCUS_ATTR)).toBe(true);
    expect(hidden.hasAttribute('tabindex')).toBe(false);

    screen.getByRole('button', { name: 'İlk düğme' }).focus();
    expect(visible.hasAttribute('tabindex')).toBe(false);
    expect(visible.hasAttribute(SKIP_FOCUS_ATTR)).toBe(false);
  });

  it('görünür main zaten önde olduğunda da aynı hedef', () => {
    render(page({ hiddenFirst: false }));
    fireEvent.click(link());
    expect(document.activeElement).toBe(screen.getByTestId('visible-main'));
  });

  it('kendi tabindex’i olan main’e dokunmaz, yalnız odaklar', () => {
    render(page());
    const visible = screen.getByTestId('visible-main');
    visible.setAttribute('tabindex', '0');
    fireEvent.click(link());
    expect(document.activeElement).toBe(visible);
    expect(visible.getAttribute('tabindex')).toBe('0');
    expect(visible.hasAttribute(SKIP_FOCUS_ATTR)).toBe(false);
  });

  it('değiştirici tuşlu tıklama ve görünür main yokken tarayıcının kendi davranışı', () => {
    render(page());
    expect(fireEvent.click(link(), { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(link(), { metaKey: true })).toBe(true);
    cleanup();

    render(
      <>
        <SkipLink>İçeriğe geç</SkipLink>
        <div style={{ display: 'none' }}>
          <main id="main" />
        </div>
      </>,
    );
    expect(visibleMain()).toBeNull();
    expect(fireEvent.click(link())).toBe(true);
  });

  it('isDisplayed: ata zincirinde display:none arar', () => {
    render(page());
    expect(isDisplayed(screen.getByTestId('hidden-main'))).toBe(false);
    expect(isDisplayed(screen.getByTestId('visible-main'))).toBe(true);
  });
});
