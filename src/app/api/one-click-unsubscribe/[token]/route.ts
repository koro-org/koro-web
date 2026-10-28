import { confirmOneClick } from '@/features/unsubscribe/server/one-click';

/**
 * RFC 8058 tek tık abonelikten çıkmanın iç hedefi (WEB-037). Tek giriş proxy'nin yeniden yazımı:
 * `POST /abonelikten-cik/<belirteç>` → burası (Traefik public `/api/*`'ı Go'ya gönderir, dışarıdan doğrudan
 * ulaşılmaz). Kural ve CSRF gerekçesi: `features/unsubscribe/server/one-click.ts`. Yalnız POST; diğer yöntemler 405.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  return confirmOneClick(request, token);
}
