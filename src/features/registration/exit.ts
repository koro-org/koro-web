import { useFormatter, useTranslations } from 'next-intl';

import { type CtaMoment, formatMoment } from '@/features/events/detail';
import type { MyRegistrationDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';

/**
 * Kayıttan çıkmanın üç ayrı işlemi (WEB-175 K06; Go `CancelMyRegistration`): onaylı kayıt **iptal edilir** (bilet geçersiz,
 * yer boşalır; kime geçeceği kesin söylenmez), onay bekleyen başvuru **geri çekilir**, sıradaki kişi **listeden çıkar**.
 * Etkinlik sayfasındaki kayıt kartı ve bilet sayfası aynı metinleri kullanır.
 */
export type Exit = 'cancel' | 'withdraw' | 'leave';

export function exitOf(status: MyRegistrationDTO['status'] | RegistrationSelfDTO['status']): Exit {
  return status === 'waitlisted' ? 'leave' : status === 'pending' ? 'withdraw' : 'cancel';
}

const TEXT = {
  cancel: {
    label: 'cancel',
    title: 'cancelTitle',
    body: 'cancelBody',
    confirm: 'cancelConfirm',
    done: 'cancelledToast',
  },
  withdraw: {
    label: 'withdraw',
    title: 'withdrawTitle',
    body: 'withdrawBody',
    confirm: 'withdrawConfirm',
    done: 'withdrawnToast',
  },
  leave: {
    label: 'leaveWaitlist',
    title: 'leaveTitle',
    body: 'leaveBody',
    confirm: 'leaveConfirm',
    done: 'leftToast',
  },
} as const;

/**
 * Çıkış işleminin metinleri. Onaylı kayıtta kulüp ayrı bir son iptal anı koyduysa (`until`) pencere gövdesinin sonuna
 * "Son iptal: yarın 18:00." eklenir.
 */
export function useExitText(exit: Exit, until?: CtaMoment) {
  const t = useTranslations('registration');
  const format = useFormatter();
  const keys = TEXT[exit];
  let deadline: string | undefined;
  if (exit === 'cancel' && until) {
    const { day, ...values } = formatMoment(format, until);
    const key = {
      today: 'cancelUntilToday',
      tomorrow: 'cancelUntilTomorrow',
      date: 'cancelUntilOn',
    } as const;
    deadline = t(key[day], values);
  }
  return {
    label: t(keys.label),
    title: t(keys.title),
    body: deadline ? `${t(keys.body)} ${deadline}` : t(keys.body),
    confirm: t(keys.confirm),
    done: t(keys.done),
  };
}
