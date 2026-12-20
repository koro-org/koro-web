import type { ReactNode } from 'react';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import {
  baglantiClassName,
  panelEtiketClassName,
  panelKartClassName,
} from '@/components/koro/panel/sayfa';
import { fieldClasses } from '@/components/ui/field';
import { cn } from '@/lib/utils';

import { AdminPageHelp } from './admin-page-help';
import { ListMain, ListReturnLink, type ListSource } from './list-return';

/**
 * P2 başlık satırı ve bölüm aralıkları. Geri bağlantısı başlıktan önce, işlemler sağda ve dar
 * ekranda altta. Kayıt özeti görünür. Liste açıklaması bilgi düğmesinden açılır. Toplama tabloları tüm genişliği kullanır.
 */
export function AdminPage({
  title,
  count,
  summary,
  help,
  back,
  list,
  actions,
  wide,
  children,
}: {
  title: string;
  /** Kaynakların “Tümü” sekmesinde de okunan sayının görsel tekrarı. */
  count?: number;
  summary?: string;
  help?: string;
  back?: { href: string; label: string };
  list?: ListSource;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const content = (
    <PanelSayfa
      genis={wide}
      className="*:min-w-0 [&>button]:self-start [&>nav>ul]:mb-0 [&>section>h2:first-child]:mt-0"
    >
      <header className="flex flex-col gap-2">
        {back ? <ListReturnLink {...back} className={cn(baglantiClassName, 'self-start')} /> : null}
        <PanelBaslik
          sag={
            help ? (
              <>
                <AdminPageHelp title={title}>{help}</AdminPageHelp>
                {actions}
              </>
            ) : (
              actions
            )
          }
        >
          {title}
          {count !== undefined ? (
            <span
              aria-hidden="true"
              className="text-lg font-semibold text-muted-foreground tabular-nums"
            >
              {count}
            </span>
          ) : null}
        </PanelBaslik>
        {summary ? <Ikincil>{summary}</Ikincil> : null}
      </header>
      {children}
    </PanelSayfa>
  );
  return list ? <ListMain source={list}>{content}</ListMain> : <main id="main">{content}</main>;
}

/** GET araması. Gizli filtreler ve uzunluk sınırı her listenin kendi sözleşmesinden gelir. */
export function AdminSearchField({
  id,
  name,
  label,
  value,
  maxLength,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  maxLength: number;
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-1.5">
      <label htmlFor={id} className={panelEtiketClassName}>
        {label}
      </label>
      <input
        className={fieldClasses.control}
        id={id}
        type="search"
        name={name}
        defaultValue={value}
        maxLength={maxLength}
        autoComplete="off"
      />
    </div>
  );
}

/** Tek formlu oluşturma sayfaları. Alanlar mobilde kartın tam genişliğini kullanır. */
export function AdminFormCard({ children }: { children: ReactNode }) {
  return (
    <div className={cn(panelKartClassName, 'max-w-2xl max-sm:p-4 [&>form]:mb-0')}>{children}</div>
  );
}
