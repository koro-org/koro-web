'use client';

import { useState } from 'react';

import { KaydetDugmesi } from '@/components/koro/kaydet-dugmesi';

/** Önizlemede kaydet simgesi: yalnız bellekte durum (etkinlik kaydetme ucu yok; WEB-097 notu). */
export function KoroSaveDemo({ title }: { title: string }) {
  const [saved, setSaved] = useState(false);
  return <KaydetDugmesi title={title} pressed={saved} onPressedChange={setSaved} />;
}
