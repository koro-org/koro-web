'use client';

import { type ReactNode, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { ApiError } from '@/lib/api/http';

import { clearHashToken, useHashToken } from '../hash-token';
import { HesapDurumu, type HesapSimgesi } from './hesap';
import { TokenConfirmForm } from './token-confirm-form';

/**
 * E-posta bağlantısıyla açılan onay sayfalarının ortak akışı (koro-design B14 "Doğrulama", WEB-110; `/dogrula`,
 * `/dogrula/eposta-degisikligi`, `/dogrula/ogrenci`). Belirteç URL parçasından okunur (`useHashToken`), yalnız düğmeyle
 * POST edilir (`TokenConfirmForm`: çift gönderim, 429 `Retry-After`, hata özeti ortak form kalıbından), başarıdan sonra
 * adres çubuğundan silinir. Hâller: okunurken (hidrasyon) "kontrol ediliyor", hazır (simge + başlık + tek cümle +
 * düğme), tamam (başlık odak alır, `role="status"`), geçersiz bağlantı (Go 422 `identity.invalid_token`: kullanılmış,
 * süresi dolmuş ya da bozuk; tek ekran), belirteç yok (`noToken`). Başka kodlar (`special`) kendi ekranına gider
 * (ör. 409 `identity.birth_date_missing`: belirteç harcanmaz, adreste kalır). Kalan Go hataları formun hata özetinde.
 */
export type TokenScreen = {
  icon: HesapSimgesi;
  tone?: 'hata';
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
};

export function TokenPage({
  id,
  confirm,
  ready,
  submit,
  checking,
  done,
  invalid,
  noToken,
  special = {},
}: {
  id: string;
  confirm: (body: { token: string }) => Promise<unknown>;
  ready: TokenScreen;
  submit: ReactNode;
  /** Okunurken gövde metni ("Bağlantın kontrol ediliyor."). */
  checking: ReactNode;
  done: TokenScreen;
  invalid: TokenScreen;
  noToken: ReactNode;
  /** Go sorun kodu → kendi ekranı. */
  special?: Readonly<Record<string, TokenScreen>>;
}) {
  const token = useHashToken();
  const [view, setView] = useState<'ready' | 'done' | 'invalid' | string>('ready');

  if (token === undefined) {
    return (
      <HesapDurumu icon={ready.icon} title={ready.title}>
        {checking}
      </HesapDurumu>
    );
  }
  if (view === 'done') return <Screen screen={done} announce />;
  if (view === 'invalid') return <Screen screen={invalid} announce />;
  const custom = special[view];
  if (custom) return <Screen screen={custom} announce />;
  if (!token) return noToken;
  return (
    <HesapDurumu
      icon={ready.icon}
      title={ready.title}
      action={
        <TokenConfirmForm
          id={id}
          token={token}
          confirm={async (body) => {
            try {
              return await confirm(body);
            } catch (error) {
              if (error instanceof ApiError && error.code === 'identity.invalid_token') {
                setView('invalid');
              } else if (error instanceof ApiError && error.code && special[error.code]) {
                setView(error.code);
              }
              throw error;
            }
          }}
          onConfirmed={() => {
            clearHashToken();
            setView('done');
          }}
        >
          {submit}
        </TokenConfirmForm>
      }
    >
      {ready.body}
    </HesapDurumu>
  );
}

function Screen({ screen, announce }: { screen: TokenScreen; announce?: boolean }) {
  return (
    <HesapDurumu
      icon={screen.icon}
      tone={screen.tone}
      title={screen.title}
      action={screen.action}
      headingRef={announce ? focusOnMount : undefined}
      role={announce ? 'status' : undefined}
    >
      {screen.body}
    </HesapDurumu>
  );
}
