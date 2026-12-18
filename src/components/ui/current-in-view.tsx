'use client';

import { type ComponentProps, type RefObject, useEffect, useRef } from 'react';

/**
 * Kayan listede etkin öğeyi (`aria-current`) görünür alana getirir: yan menü dikey, sekme şeridi yatay (WEB-142). Yalnız
 * listenin kendisi kayar; `scrollIntoView` sayfayı da oynatırdı. Öğe zaten görünüyorsa kaydırma yerinde kalır.
 * `current` değişince yeniden bakılır.
 */
export function useCurrentInView(current: string | undefined): RefObject<HTMLUListElement | null> {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = ref.current;
    const item = list?.querySelector('[aria-current]');
    if (!list || !item) return;
    const box = list.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) {
      list.scrollTop += at.top - box.top - (box.height - at.height) / 2;
    }
    if (at.left < box.left || at.right > box.right) {
      list.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
    }
  }, [current]);
  return ref;
}

/** Aynı davranışlı `<ul>`: sunucuda çizilen şerit (`LinkTabs`) için. JS'siz yalnız kaydırma olmaz. */
export function CurrentInViewList({
  current,
  ...props
}: ComponentProps<'ul'> & { current: string }) {
  const ref = useCurrentInView(current);
  return <ul ref={ref} {...props} />;
}
