import { MAILPIT_URL } from './env';

/**
 * Mailpit API'sinden (yığının SMTP'si; koro-backend `loadtest/compose.yaml`) Go'nun e-posta bağlantısını okur.
 * Go bağlantıları `<APP_LINK_BASE_URL><sabit yol>#token=<belirteç>` biçimindedir (BE-096); yalnız yol + parça döner,
 * test onu kendi `baseURL`'ine göre açar (Next `EMAIL_LINK_REDIRECTS` Türkçe sayfaya yönlendirir).
 */
type MessageSummary = { ID: string; Created: string };
type SearchResult = { messages?: MessageSummary[] };
type Message = { Text?: string; HTML?: string };

/** Go'nun e-posta bağlantı yolları (koro-backend `internal/platform/applink`). */
const LINK_PATHS = {
  'verify-email': '/auth/verify-email',
  'reset-password': '/auth/reset-password',
  'accept-invitation': '/invitations/accept',
} as const;
export type EmailLinkKind = keyof typeof LINK_PATHS;

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_URL}${path}`, {
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Mailpit ${path}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/**
 * `to` adresine `since`'ten sonra gelen ve `kind` bağlantısını taşıyan ilk e-postanın yolu (ör.
 * `/auth/verify-email#token=…`). E-posta outbox → worker → SMTP ile birkaç saniyede gelir; en çok `timeoutMs` bekler.
 */
export async function emailLink(
  to: string,
  kind: EmailLinkKind,
  { since, timeoutMs = 60_000 }: { since: Date; timeoutMs?: number },
): Promise<string> {
  const query = encodeURIComponent(`to:"${to}"`);
  const pattern = new RegExp(`https?://[^\\s"'<>]+(${LINK_PATHS[kind]}#token=[A-Za-z0-9_-]+)`);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const list = await getJson<SearchResult>(`/api/v1/search?query=${query}&limit=20`);
    // Saat farkına pay: Mailpit `Created`'ı kendi saatiyle yazar.
    const fresh = (list.messages ?? []).filter(
      (m) => new Date(m.Created).getTime() >= since.getTime() - 5_000,
    );
    for (const summary of fresh) {
      const message = await getJson<Message>(`/api/v1/message/${summary.ID}`);
      const match = pattern.exec(`${message.Text ?? ''}\n${message.HTML ?? ''}`);
      if (match) return match[1]!;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    `Mailpit: ${to} adresine ${kind} bağlantılı e-posta ${timeoutMs} ms içinde gelmedi`,
  );
}
