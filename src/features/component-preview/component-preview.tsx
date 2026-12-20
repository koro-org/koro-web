'use client';

import { DownloadIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { LinkTabs } from '@/components/ui/link-tabs';
import { PageHeader } from '@/components/ui/page-header';
import { SaveBar } from '@/components/ui/save-bar';
import { toast } from '@/components/ui/toast';
import { themeAttribute } from '@/features/theme/theme';
import { useTheme } from '@/features/theme/theme-provider';

import { OverlayDemos } from './overlays';
import { SAMPLE_SOURCES } from './sample-data';
import { PREVIEW_PATH, PREVIEW_STATUSES, type PreviewStatus } from './status';
import { DataTableDemo } from './table-demo';
import { ThemeMatrix, type PreviewTheme } from './theme-matrix';

/** Koro iki tema taşır (koro-design v1.2: mavi tema kalktı, WEB-165). */
const THEMES: readonly PreviewTheme[] = ['beyaz', 'gece'];

/**
 * Bileşen önizlemesi (WEB-093; `/bilesenler`, yalnız `KORO_COMPONENT_PREVIEW` açıkken). Sonraki ekran paketleri
 * (WEB-094+) bileşenlerin örnek kullanımını buradan görür; e2e her sayfa denetimini (axe, 360 px, CSP) burada da yapar.
 *
 * Tema seçici `<html data-theme>`'i değiştirir (katmanlar da o temayla açılır); sayfadan çıkınca kullanıcının kayıtlı
 * tercihine döner (`useTheme`, WEB-183). Buradaki seçim saklanmaz; kalıcı tercih üst çubuktaki `ThemeMenu`'dedir. Yoğunluk seçici panel ölçüsünü (`data-density="panel"`) gösterir.
 */
export function ComponentPreview({ status }: { status: PreviewStatus }) {
  const t = useTranslations('componentPreview');
  const tUi = useTranslations('ui');
  const [theme, setTheme] = useState<PreviewTheme | 'system'>('system');
  const [density, setDensity] = useState<'site' | 'panel'>('site');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
  const saved = themeAttribute(useTheme().choice);
  useEffect(
    () => () => {
      if (saved) document.documentElement.dataset.theme = saved;
      else delete document.documentElement.dataset.theme;
    },
    [saved],
  );

  const counts = {
    all: SAMPLE_SOURCES.length,
    failed: SAMPLE_SOURCES.filter((s) => s.status === 'failed').length,
    paused: SAMPLE_SOURCES.filter((s) => s.status === 'paused').length,
  };

  return (
    <div data-density={density === 'panel' ? 'panel' : undefined}>
      <PageHeader
        title={t('title')}
        count={SAMPLE_SOURCES.length}
        breadcrumb={[{ href: '/', label: t('header.breadcrumb') }]}
        actions={
          <Button>
            <PlusIcon aria-hidden="true" />
            {t('table.add')}
          </Button>
        }
        menu={
          <DropdownMenuItem onSelect={() => toast.info(t('header.export'))}>
            <DownloadIcon aria-hidden="true" />
            {t('header.export')}
          </DropdownMenuItem>
        }
      />
      <div className="mb-6 flex flex-wrap gap-x-6 gap-y-3">
        <div role="group" aria-label={t('theme.label')} className="flex flex-wrap gap-2">
          {(['system', ...THEMES] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={theme === value ? 'default' : 'outline'}
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
            >
              {t(`theme.${value}`)}
            </Button>
          ))}
        </div>
        <div role="group" aria-label={t('density.label')} className="flex flex-wrap gap-2">
          {(['site', 'panel'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={density === value ? 'default' : 'outline'}
              aria-pressed={density === value}
              onClick={() => setDensity(value)}
            >
              {t(`density.${value}`)}
            </Button>
          ))}
        </div>
      </div>

      <section aria-labelledby="bilesen-katmanlar" className="mb-8">
        <h2 id="bilesen-katmanlar">{t('overlays')}</h2>
        <OverlayDemos />
      </section>

      <section aria-labelledby="bilesen-tablo" className="mb-8">
        <h2 id="bilesen-tablo">{t('table.title')}</h2>
        <LinkTabs
          label={t('header.statusLabel')}
          value={status}
          items={PREVIEW_STATUSES.map((value) => ({
            value,
            href: value === 'all' ? PREVIEW_PATH : `${PREVIEW_PATH}?durum=${value}`,
            label: t(`header.${value}`),
            count: counts[value],
          }))}
        />
        <DataTableDemo status={status} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setDirty(true)}>
            {t('header.edit')}
          </Button>
        </div>
        <SaveBar visible={dirty} message={tUi('unsavedChanges')}>
          <Button variant="secondary" size="sm" onClick={() => setDirty(false)}>
            {t('matrix.secondary')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setDirty(false);
              toast.success(t('header.saved'));
            }}
          >
            {t('header.save')}
          </Button>
        </SaveBar>
      </section>

      {THEMES.map((value) => (
        <ThemeMatrix key={value} theme={value} />
      ))}
    </div>
  );
}
