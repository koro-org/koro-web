'use client';

import { createContext, type ReactNode, useContext, useState } from 'react';

import {
  focusedElement,
  type FocusPlace,
  focusPlace,
  returnFocus,
} from '@/components/forms/return-focus';

const OpenerContext = createContext<FocusPlace | null>(null);

/**
 * Ortak pencerelerin (`Dialog`, `AlertDialog`, `Sheet`, `KoroSheet`) kökü: denetimli pencere (`open`) açılırken odağın
 * yerini alır (WEB-219). Yer açılış çiziminde okunur: o an odak hâlâ düğmede ya da menü öğesindedir; içerik takılınca
 * menü kalkmış, odak pencereye geçmiş olur. `open` verilmeyen pencerenin tetikleyicisi vardır, odağı Radix yönetir.
 */
export function OpenerFocus({
  open = false,
  children,
}: {
  open?: boolean | undefined;
  children: ReactNode;
}) {
  const [wasOpen, setWasOpen] = useState(false);
  const [place, setPlace] = useState<FocusPlace | null>(null);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && typeof document !== 'undefined') setPlace(focusPlace(focusedElement()));
  }
  return <OpenerContext value={place}>{children}</OpenerContext>;
}

/**
 * Pencere içeriğinin `onCloseAutoFocus`'u. Çağıran kendi işleyicisini verdiyse yalnız o çalışır. Yoksa önce Radix odağı
 * tetikleyiciye verir; odak hâlâ boştaysa (tetikleyici yok ya da kalkmış) açılıştaki yere döner.
 */
export function useCloseAutoFocus(own: ((event: Event) => void) | undefined) {
  const place = useContext(OpenerContext);
  return (
    own ??
    (() => {
      if (place) queueMicrotask(() => returnFocus(place));
    })
  );
}
