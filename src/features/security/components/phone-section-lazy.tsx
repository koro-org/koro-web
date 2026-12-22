'use client';

import dynamic from 'next/dynamic';

import { lazyForm } from '@/components/forms/lazy-form';

/** Koşul kapısının muaf bölümü (`TermsGate`): formları oturumlu her sayfanın kabuğuna girmez, çizilince iner. */
export const LazyPhoneSection = dynamic(() =>
  import('./phone-section')
    .then((module) => module.PhoneSection)
    .catch(() =>
      lazyForm({
        name: 'phone-section',
        load: () => import('./phone-section').then((module) => module.PhoneSection),
      }),
    ),
);
