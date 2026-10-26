'use client';

import { useState } from 'react';

import { etagOf, ifMatchHeaders, isPreconditionFailed } from '@/lib/api/etag';

/**
 * Sürümlü kaynağı düzenleyen formun ETag durumu (WEB-010). Sunucu sayfası kaynağı `ETag`'iyle okur
 * (`fetchMineVersioned`) ve formu `serverEtag` ile çizer; form güncellemeyi `send` ile gönderir:
 *
 * - istek `If-Match: <güncel ETag>` taşır; başarıda yanıtın ETag'i benimsenir (aynı formdan ikinci kayıt da geçer);
 * - 412 → `stale` (başkası arada güncelledi): form "güncel hâlini yükle" bildirimini gösterir (`StaleNotice`), hata
 *   yine fırlar (ApiForm iletisini gösterir);
 * - sunucu verisi yenilenince (`router.refresh()`) gelen ETag bizim kaydımızın sonucuysa form yerinde kalır; başka bir
 *   sürümse (başkasının değişikliği, "yeniden yükle") `generation` artar: çağıran formu `key={generation}` ile güncel
 *   veriyle yeniden kurar, bayat bildirim kalkar. Girdiler kendiliğinden ezilmez: kullanıcı yeniden yüklemeyi seçer.
 */
type State = { server?: string; current?: string; generation: number; stale: boolean };

export type EtagVersion = {
  etag?: string;
  generation: number;
  stale: boolean;
  send: <R extends { headers: Headers }>(
    request: (headers: Record<string, string>) => Promise<R>,
  ) => Promise<R>;
};

export function useEtagVersion(serverEtag: string | undefined): EtagVersion {
  const [state, setState] = useState<State>({
    server: serverEtag,
    current: serverEtag,
    generation: 0,
    stale: false,
  });
  let s = state;
  if (s.server !== serverEtag) {
    // React'in "önceki prop'a göre durum" kalıbı: render sırasında türetilir.
    const ours = serverEtag !== undefined && serverEtag === s.current;
    s = {
      server: serverEtag,
      current: serverEtag,
      generation: ours ? s.generation : s.generation + 1,
      stale: ours ? s.stale : false,
    };
    setState(s);
  }

  const send: EtagVersion['send'] = async (request) => {
    try {
      // Gönderim render'daki güncel sürümle yapılır; ApiForm/ActionButton aynı anda ikinci gönderime izin vermez.
      const response = await request(ifMatchHeaders(s.current));
      const next = etagOf(response);
      setState((p) => ({ ...p, current: next ?? p.current, stale: false }));
      return response;
    } catch (error) {
      if (isPreconditionFailed(error)) setState((p) => ({ ...p, stale: true }));
      throw error;
    }
  };

  return { etag: s.current, generation: s.generation, stale: s.stale, send };
}
