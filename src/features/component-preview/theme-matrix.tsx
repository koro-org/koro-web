'use client';

import { CalendarSearchIcon, CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Avatar, AvatarFallback, initials } from '@/components/ui/avatar';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { FieldError, FieldHint } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Notice } from '@/components/ui/notice';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Stat, StatGrid } from '@/components/ui/stat';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

import { SAMPLE_APPLICATIONS, SAMPLE_STATS } from './sample-data';

export type PreviewTheme = 'beyaz' | 'mavi' | 'gece';

const STATUS_KEY = { pending: 'pending', approved: 'active', rejected: 'rejected' } as const;

/**
 * Bir temanın bütün durağan bileşenleri. `data-theme` alt ağaca token'ları yeniden tanımlar (`globals.css`), böylece
 * üç tema aynı sayfada yan yana görünür. Katmanlar (`<body>`'ye taşınan diyalog, menü) sayfanın teması ile açılır.
 */
export function ThemeMatrix({ theme }: { theme: PreviewTheme }) {
  const t = useTranslations('componentPreview');
  const id = useId();
  const field = (name: string) => `${id}-${name}`;
  const club = SAMPLE_APPLICATIONS[0].club;

  return (
    <section
      data-theme={theme}
      aria-labelledby={field('title')}
      className="mb-8 rounded-koro-pano border bg-background p-4 text-foreground sm:p-6"
    >
      <h2 id={field('title')} className="mt-0">
        {t('matrix.title', { theme: t(`theme.${theme}`) })}
      </h2>

      <h3>{t('matrix.buttons')}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Button>{t('matrix.primary')}</Button>
        <Button variant="secondary">{t('matrix.secondary')}</Button>
        <Button variant="outline">{t('matrix.outline')}</Button>
        <Button variant="ghost">{t('matrix.ghost')}</Button>
        <Button variant="destructive">{t('matrix.destructive')}</Button>
        <Button variant="link">{t('matrix.link')}</Button>
        <Button size="sm" aria-disabled="true">
          {t('matrix.disabled')}
        </Button>
        <Button size="icon" variant="outline" aria-label={t('matrix.primary')}>
          <CalendarSearchIcon aria-hidden="true" />
        </Button>
      </div>

      <h3>{t('matrix.badges')}</h3>
      <div className="flex flex-wrap gap-2">
        <Badge variant={statusBadgeVariant('active')}>
          <CheckIcon aria-hidden="true" />
          {t('matrix.active')}
        </Badge>
        <Badge variant={statusBadgeVariant('pending')}>{t('matrix.pending')}</Badge>
        <Badge variant={statusBadgeVariant('rejected')}>{t('matrix.rejected')}</Badge>
        <Badge variant="outline">{t('matrix.draft')}</Badge>
        <Badge variant="default">{t('matrix.new')}</Badge>
      </div>

      <h3>{t('matrix.notices')}</h3>
      <div className="flex flex-col gap-2">
        <Notice>{t('matrix.noticeInfo')}</Notice>
        <Notice variant="success">{t('matrix.noticeSuccess')}</Notice>
        <Notice variant="warning">{t('matrix.noticeWarning')}</Notice>
        <Notice variant="destructive">{t('matrix.noticeError')}</Notice>
      </div>

      <h3>{t('matrix.form')}</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={field('name')}>{t('matrix.inputLabel')}</Label>
          <Input id={field('name')} aria-describedby={field('name-hint')} autoComplete="off" />
          <FieldHint id={field('name-hint')}>{t('matrix.inputHint')}</FieldHint>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={field('name-error')}>{t('matrix.inputLabel')}</Label>
          <Input
            id={field('name-error')}
            aria-invalid="true"
            aria-describedby={field('name-error-text')}
            autoComplete="off"
          />
          <FieldError id={field('name-error-text')}>{t('matrix.inputError')}</FieldError>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={field('category')}>{t('matrix.selectLabel')}</Label>
          <NativeSelect id={field('category')} defaultValue="">
            <NativeSelectOption value="" disabled>
              {t('matrix.selectPlaceholder')}
            </NativeSelectOption>
            <NativeSelectOption value="tech">{t('matrix.categoryTech')}</NativeSelectOption>
            <NativeSelectOption value="art">{t('matrix.categoryArt')}</NativeSelectOption>
            <NativeSelectOption value="sport">{t('matrix.categorySport')}</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={field('about')}>{t('matrix.textareaLabel')}</Label>
          <Textarea id={field('about')} rows={3} />
        </div>
        <div className="flex items-center gap-3">
          <Checkbox id={field('terms')} defaultChecked />
          <Label htmlFor={field('terms')} className="font-normal">
            {t('matrix.checkbox')}
          </Label>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span id={field('switch')} className="text-sm">
            {t('matrix.switch')}
          </span>
          <Switch aria-labelledby={field('switch')} defaultChecked />
        </div>
      </div>

      <h3>{t('matrix.tabs')}</h3>
      <Tabs defaultValue="overview">
        <TabsList aria-label={t('matrix.tabsLabel')}>
          <TabsTrigger value="overview">{t('matrix.tabOverview')}</TabsTrigger>
          <TabsTrigger value="members">
            {t('matrix.tabMembers')}
            <Badge variant="secondary">24</Badge>
          </TabsTrigger>
          <TabsTrigger value="events">{t('matrix.tabEvents')}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <p className="mb-0 text-sm">{t('matrix.tabOverviewBody')}</p>
        </TabsContent>
        <TabsContent value="members">
          <p className="mb-0 text-sm">{t('matrix.tabMembersBody')}</p>
        </TabsContent>
        <TabsContent value="events">
          <p className="mb-0 text-sm">{t('matrix.tabEventsBody')}</p>
        </TabsContent>
      </Tabs>

      <h3>{t('matrix.card')}</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-12">
              <AvatarFallback aria-hidden="true">{initials(club)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="mb-0 font-bold">{club}</p>
              <p className="mb-0 text-sm text-muted-foreground">{t('matrix.cardMeta')}</p>
            </div>
          </div>
          <Separator />
          <Button size="sm" variant="outline" className="self-start">
            {t('matrix.follow')}
          </Button>
        </Card>
        <Card aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">{t('matrix.cardLoading')}</span>
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-px w-full" />
          <Skeleton className="h-10 w-28 rounded-full" />
        </Card>
      </div>

      <h3>{t('matrix.stats')}</h3>
      <StatGrid>
        <Stat label={t('matrix.statPending')} value={SAMPLE_STATS.pending} />
        <Stat label={t('matrix.statWeek')} value={SAMPLE_STATS.week} />
        <Stat label={t('matrix.statClubs')} value={SAMPLE_STATS.clubs} />
      </StatGrid>

      <h3>{t('matrix.table')}</h3>
      <Table>
        <TableCaption>{t('matrix.tableCaption')}</TableCaption>
        <TableHead>
          <tr>
            <TableHeader>{t('table.name')}</TableHeader>
            <TableHeader>{t('table.status')}</TableHeader>
          </tr>
        </TableHead>
        <TableBody>
          {SAMPLE_APPLICATIONS.map((row) => (
            <TableRow key={row.id}>
              <TableRowHeader>{row.club}</TableRowHeader>
              <TableCell label={t('table.status')}>
                <Badge variant={statusBadgeVariant(row.status)}>
                  {t(`matrix.${STATUS_KEY[row.status]}`)}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <h3>{t('matrix.empty')}</h3>
      <EmptyState
        title={t('matrix.emptyTitle')}
        description={t('matrix.emptyDescription')}
        action={<Button size="sm">{t('matrix.emptyAction')}</Button>}
      />
      <div className="mt-4">
        <Spinner label={t('matrix.spinner')} />
      </div>
    </section>
  );
}
