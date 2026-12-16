'use client';

import { LayoutGridIcon, TableIcon, XIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

/**
 * Sponsorluk sonuçlarının görünüm anahtarı (prototip `p2-gorunum`: Kartlar | Tablo; WAI-ARIA sekmeleri). İçerik
 * sunucuda çizilir, burada yalnız hangi panelin görüneceği seçilir.
 */
export function SponsorGorunum({
  baslik,
  kapsam,
  ozet,
  not,
  kartlar,
  tablo,
  etiketler,
}: {
  baslik: ReactNode;
  kapsam: ReactNode;
  ozet: ReactNode;
  not?: ReactNode;
  kartlar: ReactNode;
  tablo: ReactNode;
  etiketler: { gorunum: string; kartlar: string; tablo: string };
}) {
  const sekme =
    'inline-flex min-h-11 items-center gap-1.5 rounded-full border-0 px-4 text-sm font-semibold text-foreground after:hidden aria-selected:bg-card aria-selected:text-primary aria-selected:ring-1 aria-selected:ring-border aria-selected:ring-inset lg:min-h-8 [&_svg]:size-4';
  return (
    <Tabs defaultValue="kartlar" className="gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {baslik}
        {kapsam}
        <TabsList
          aria-label={etiketler.gorunum}
          className="ml-auto inline-flex gap-0.5 rounded-full border-0 bg-muted p-0.5"
        >
          <TabsTrigger value="kartlar" className={sekme}>
            <LayoutGridIcon aria-hidden="true" />
            {etiketler.kartlar}
          </TabsTrigger>
          <TabsTrigger value="tablo" className={sekme}>
            <TableIcon aria-hidden="true" />
            {etiketler.tablo}
          </TabsTrigger>
        </TabsList>
      </div>
      {ozet}
      {not}
      <TabsContent value="kartlar" className="flex flex-col gap-4">
        {kartlar}
      </TabsContent>
      <TabsContent value="tablo" className="flex flex-col gap-2">
        {tablo}
      </TabsContent>
    </Tabs>
  );
}

/**
 * Tablo satırındaki etkinlik adı: yan paneli (prototip `p1-yan`, `ui/Sheet`) açan düğme. Panel başlığı etkinlik adı,
 * altında düzenleyen; gövde ve alt eylemler sunucuda çizilir. İlk odak "Kapat"ta.
 */
export function EtkinlikYanPaneli({
  ad,
  altBaslik,
  takvim,
  kapat,
  eylem,
  children,
}: {
  ad: string;
  altBaslik: string;
  takvim: ReactNode;
  kapat: string;
  eylem?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger className="cursor-pointer rounded-sm border-0 bg-transparent p-0 text-start font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
        {ad}
      </SheetTrigger>
      <SheetContent className="gap-0 rounded-l-2xl p-0 sm:max-w-110" showCloseButton={false}>
        <SheetHeader className="flex-row items-start gap-3 border-b px-6 pt-6 pb-4">
          <div className="pt-1.5">{takvim}</div>
          <div className="min-w-0 flex-1">
            <SheetTitle className="panel-baslik-2">{ad}</SheetTitle>
            <SheetDescription className="panel-govde-kucuk">{altBaslik}</SheetDescription>
          </div>
          <SheetClose
            aria-label={kapat}
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}
          >
            <XIcon aria-hidden="true" />
          </SheetClose>
        </SheetHeader>
        <div className="flex flex-col px-6 py-2">{children}</div>
        <SheetFooter className="gap-3 px-6">
          <SheetClose autoFocus className={buttonVariants({ variant: 'secondary' })}>
            {kapat}
          </SheetClose>
          {eylem}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
