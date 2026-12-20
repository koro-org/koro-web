'use client';

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

import { THEME_CHOICES, type ThemeChoice } from './theme';
import { useTheme } from './theme-provider';

const ICONS = { sistem: MonitorIcon, beyaz: SunIcon, gece: MoonIcon } as const;

function isChoice(value: string): value is ThemeChoice {
  return (THEME_CHOICES as readonly string[]).includes(value);
}

/**
 * Tema seçici (WEB-183): simgeli düğme (seçili temanın simgesi) → açılır menüde Sistem · Açık · Gece radyo öğeleri
 * (`menuitemradio` + `aria-checked`; ok tuşları, Enter/Space, Esc). Düğmenin adı seçimi de söyler ("Tema: Gece").
 * Ana site üst çubuğunda, eski panel kabuğunun oturum parçasında ve panel kabuğunun üst çubuğunda. koro-design'da
 * ürün içi tema seçici tasarımı yok (prototip çubuğu yalnız önizleme aracı); sade seçim, soru tasarım listesinde.
 */
export function ThemeMenu({ className }: { className?: string }) {
  const t = useTranslations('theme');
  const { choice, setChoice } = useTheme();
  const Icon = ICONS[choice];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn('shrink-0 rounded-full', className)}
          aria-label={t('trigger', { current: t(`choices.${choice}`) })}
          data-theme-choice={choice}
        >
          <Icon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel>{t('label')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={choice}
          onValueChange={(value) => {
            if (isChoice(value)) setChoice(value);
          }}
        >
          {THEME_CHOICES.map((value) => {
            const ItemIcon = ICONS[value];
            return (
              <DropdownMenuRadioItem key={value} value={value} className="min-h-11">
                <ItemIcon aria-hidden="true" />
                {t(`choices.${value}`)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
