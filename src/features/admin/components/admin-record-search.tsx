'use client';

import { useCommandState } from 'cmdk';
import { Building2Icon, SearchIcon, UserRoundIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { usePanelCommandGo } from '@/components/shell/panel-command';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { adminQueryUsers } from '@/lib/api/generated/endpoints/identity/identity';
import { adminListOrgs } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { AdminOrgDTO, AdminUserSummaryDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Yönetimin ⌘K "kayda git" grubu (07 §5.1; WEB-095), var olan yönetim arama uçlarıyla:
 * - **Kuruluşlar** (`adminListOrgs` `q`; ad kişisel veri değil, sözleşmenin izin listesinde): 2 karakterden sonra
 *   250 ms beklemeli, önceki istek iptal edilir, en çok 5 sonuç. E-posta işareti (@) yazılınca
 *   otomatik arama durur, adres kuruluş sorgusuna girmez.
 * - **Kullanıcılar** (`adminQueryUsers`, POST gövdesi): kişisel ölçüt olduğundan ve Go her aramayı bulunanlarla
 *   denetim kaydına yazdığından (hız sınırlı) yazarken aranmaz; yalnız "Kullanıcılarda ara" seçilince bir kez.
 * Ölçüt ve sonuçlar yalnız bu bileşenin belleğinde (adres, geçmiş, sorgu önbelleği, depo yok); palet kapanınca gider.
 * Hata ya da 403 sessizce sonuç yok sayılır (kullanıcıda tek satır "Arama yapılamadı."). Yetki Go'da; gruplar rol
 * ipucuyla (`users`: `userSearch`, `orgs`: `orgList`) açılır.
 */
const MIN_QUERY = 2;
const MAX_QUERY = 100;
const LIMIT = 5;
const DEBOUNCE_MS = 250;

type Found<T> = { query: string; items: T[] } | { query: string; failed: true };

export function AdminRecordSearch({ users, orgs }: { users: boolean; orgs: boolean }) {
  const t = useTranslations('admin.nav.search');
  const tKind = useTranslations('admin.orgKinds');
  const go = usePanelCommandGo();
  const search = useCommandState((state) => state.search);
  const searchOrgs = orgs && !search.includes('@');
  const query = search.trim().slice(0, MAX_QUERY);
  const ready = query.length >= MIN_QUERY;
  const [orgResult, setOrgResult] = useState<Found<AdminOrgDTO>>();
  const [userResult, setUserResult] = useState<Found<AdminUserSummaryDTO>>();

  useEffect(() => {
    if (!searchOrgs || !ready) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      adminListOrgs({ q: query, limit: LIMIT }, { ...NO_STORE, signal: controller.signal })
        .then((response) => setOrgResult({ query, items: okData(response).items }))
        .catch(() => {
          if (!controller.signal.aborted) setOrgResult({ query, failed: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchOrgs, ready, query]);

  const searchUsers = () => {
    const asked = query;
    adminQueryUsers({ q: asked, limit: LIMIT }, NO_STORE)
      .then((response) => setUserResult({ query: asked, items: okData(response).items }))
      .catch(() => setUserResult({ query: asked, failed: true }));
  };

  if (!ready || (!users && !searchOrgs)) return null;
  const orgItems =
    searchOrgs && orgResult?.query === query && 'items' in orgResult ? orgResult.items : [];
  const userFound = userResult?.query === query ? userResult : undefined;

  return (
    <CommandGroup heading={t('heading')}>
      {orgItems.map((org) => (
        <CommandItem
          key={org.org_id}
          value={`org ${org.org_id}`}
          onSelect={() => go(ADMIN_PATHS.org(org.org_id))}
        >
          <Building2Icon aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{org.name}</span>
          <span className="text-xs text-muted-foreground">{tKind(org.kind)}</span>
        </CommandItem>
      ))}
      {users && !userFound ? (
        <CommandItem value={`users ${query}`} onSelect={searchUsers}>
          <SearchIcon aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{t('users', { query })}</span>
        </CommandItem>
      ) : null}
      {userFound && 'items' in userFound
        ? userFound.items.map((user) => (
            <CommandItem
              key={user.user_id}
              value={`user ${user.user_id}`}
              onSelect={() => go(ADMIN_PATHS.user(user.user_id))}
            >
              <UserRoundIcon aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">
                {[user.first_name, user.last_name].filter(Boolean).join(' ') || t('noName')}
              </span>
              {user.email ? (
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              ) : null}
            </CommandItem>
          ))
        : null}
      {userFound && 'items' in userFound && userFound.items.length === 0 ? (
        <CommandItem value={`users-none ${query}`} disabled>
          {t('noUsers')}
        </CommandItem>
      ) : null}
      {(userFound && 'failed' in userFound) ||
      (searchOrgs && orgResult?.query === query && 'failed' in orgResult) ? (
        <CommandItem value={`search-failed ${query}`} disabled>
          {t('failed')}
        </CommandItem>
      ) : null}
    </CommandGroup>
  );
}
