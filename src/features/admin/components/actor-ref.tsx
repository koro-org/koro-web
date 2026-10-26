import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Bir işlemi yapan/başlatan kişinin gösterimi (dört göz adımları, moderasyon kararları): oturumdaki kullanıcıysa "sen",
 * değilse hesap özetine bağlantı (kimlik yolda; ad için ayrı okuma yapılmaz). Kimlik yoksa (sistem, eski satır) "sistem".
 */
export function ActorRef({ userId, me }: { userId?: string; me: string }) {
  const t = useTranslations('admin.actor');
  if (!userId) return <>{t('system')}</>;
  if (userId === me) return <>{t('you')}</>;
  return <Link href={ADMIN_PATHS.user(userId)}>{t('other')}</Link>;
}
