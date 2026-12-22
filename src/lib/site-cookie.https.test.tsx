// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://koro.example/" }
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { usePanelCollapsed } from '@/components/shell/panel-collapse';
import { rememberRegistration, takeRegistrationPath } from '@/features/auth/pending-registration';
import { ThemeProvider, useTheme } from '@/features/theme/theme-provider';

/** HTTPS'te gerçek çerez deposu (jsdom önek kurallarını uygular): önekli adlar ve eski adlardan taşıma (WEB-223). */
const ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  rememberRegistration();
  for (const part of document.cookie.split(';')) {
    document.cookie = `${part.split('=')[0]!.trim()}=; Max-Age=0; Path=/; Secure`;
  }
  expect(document.cookie).toBe('');
});

describe('HTTPS çerezleri', () => {
  it('depo öneki denetler: Secure olmayan __Host- çerezi yazılmaz', () => {
    document.cookie = '__Host-deneme=1; Path=/';
    expect(document.cookie).toBe('');
  });

  it('tema: eski tercih açılışta yeni ada taşınır, seçim yalnız yeni ada yazılır', () => {
    document.cookie = 'koro_tema=gece; Path=/; Secure';
    const { result } = renderHook(useTheme, {
      wrapper: ({ children }) => <ThemeProvider initial="gece">{children}</ThemeProvider>,
    });
    expect(document.cookie).toBe('__Host-koro_tema=gece');
    act(() => result.current.setChoice('beyaz'));
    expect(document.cookie).toBe('__Host-koro_tema=beyaz');
    act(() => result.current.setChoice('sistem'));
    expect(document.cookie).toBe('');
  });

  it('tema: ikisi de varsa yeni ad geçerli, eski silinir', () => {
    document.cookie = 'koro_tema=gece; Path=/; Secure';
    document.cookie = '__Host-koro_tema=beyaz; Path=/; Secure';
    renderHook(useTheme, {
      wrapper: ({ children }) => <ThemeProvider initial="beyaz">{children}</ThemeProvider>,
    });
    expect(document.cookie).toBe('__Host-koro_tema=beyaz');
  });

  it('yan menü: eski tercih taşınır, genişletince ikisi de silinir', () => {
    document.cookie = 'koro_panel_menu=dar; Path=/';
    const { result } = renderHook(() => usePanelCollapsed(true));
    expect(document.cookie).toBe('__Host-koro_panel_menu=dar');
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(document.cookie).toBe('');
    expect(result.current[0]).toBe(false);
  });

  it('kayıt: __Secure- önekiyle dar yolda; eski addaki etkinlik de bir kez okunur', () => {
    rememberRegistration(ID);
    expect(document.cookie).toBe('');
    window.history.replaceState(null, '', '/dogrula');
    expect(document.cookie).toBe(`__Secure-koro_kayit_etkinligi=${ID}`);
    expect(takeRegistrationPath()).toBe(`/etkinlikler/${ID}#kayit`);
    expect(document.cookie).toBe('');

    document.cookie = `koro_kayit_etkinligi=${ID}; Path=/dogrula; Secure`;
    expect(takeRegistrationPath()).toBe(`/etkinlikler/${ID}#kayit`);
    expect(document.cookie).toBe('');
  });
});
