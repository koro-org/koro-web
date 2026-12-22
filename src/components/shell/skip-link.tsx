'use client';

import type { MouseEvent, ReactNode } from 'react';

/** Atlama hedefi: her sayfanın `<main id="main">`'i (sayfa çizer; kabuk değil). */
export const MAIN_ID = 'main';
/** Bağlantının odak için geçici `tabindex` verdiği `main`; odak halkası bu işaretle bastırılır (`globals.css`). */
export const SKIP_FOCUS_ATTR = 'data-skip-focus';

/**
 * Öğe görüntüleniyor mu: kendisinde ve atalarında `display: none` yok. React `<Activity mode="hidden">` gizli ağacın
 * kök DOM düğümlerine `display: none` koyar (Next Cache Components'in sakladığı önceki sayfalar).
 */
export function isDisplayed(el: Element): boolean {
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false;
  }
  return true;
}

/**
 * Görünür `<main id="main">`. `cacheComponents: true` ile istemci geçişinde önceki sayfalar (en çok 3 rota) DOM'da
 * gizli kalır; kimlik yinelenir ve kimlikle çözümleme belge sırasındaki ilk öğeye gider (Next'in iç sırasına bağlı).
 */
export function visibleMain(root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(`main#${MAIN_ID}`)) {
    if (isDisplayed(el)) return el;
  }
  return null;
}

/**
 * Odağı `main`'e taşır: sıralı gezinme oradan sürer, ekran okuyucu ana bölgeyi duyurur. Odaklanamıyorsa geçici
 * `tabindex="-1"` (odak çıkınca kaldırılır; fareyle tıklama `main`'i odak hedefi yapmasın).
 */
export function focusMain(main: HTMLElement, options?: FocusOptions) {
  if (!main.hasAttribute('tabindex')) {
    main.setAttribute('tabindex', '-1');
    main.setAttribute(SKIP_FOCUS_ATTR, '');
    main.addEventListener(
      'blur',
      () => {
        main.removeAttribute('tabindex');
        main.removeAttribute(SKIP_FOCUS_ATTR);
      },
      { once: true },
    );
  }
  main.focus(options);
}

/**
 * "İçeriğe geç" (WEB-048, WEB-087). Hidrasyondan önce ve JS'siz düz `#main` bağlantısıdır (tam yüklemede tek `main`).
 * Hidrasyondan sonra tıklama/Enter **görünür** `main`'e odaklanır: istemci geçişinde gizli tutulan önceki sayfanın
 * `main#main`'i hedef olamaz ve adres `#main` almaz (yönlendiriciye dokunmaz). Değiştirici tuşlu/orta tık ve görünür
 * `main` yoksa tarayıcının kendi davranışı.
 */
export function SkipLink({ children, className }: { children: ReactNode; className?: string }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const main = visibleMain();
    if (!main) return;
    event.preventDefault();
    focusMain(main);
  };
  return (
    <a href={`#${MAIN_ID}`} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
