'use client';

import { HomeNavigation } from '@/app/home/HomeNavigation';
import { HeroThemeToggle } from '@/app/hero/HeroThemeToggle';
import type { HeroTheme } from '@/app/hero/AppPreview';

/**
 * The site's one navbar: the hero/hero3 configuration of HomeNavigation
 * (green light-mode logo, no menu indicators, support link, theme toggle).
 * Pages pass their theme pair; everything else stays identical across pages.
 */
export function SiteNav({
  theme,
  onToggleTheme,
  sectionBase = '/home',
  downloadHref = '/download',
}: {
  theme: HeroTheme;
  onToggleTheme: () => void;
  sectionBase?: string;
  downloadHref?: string;
}) {
  return (
    <HomeNavigation
      sectionBase={sectionBase}
      brandLogo={theme === 'light' ? '/brand/logo/trilorah-hero-light-green.svg' : '/brand/logo/trilorah-hero.svg'}
      showMenuIndicators={false}
      showSupport
      downloadHref={downloadHref}
      themeControl={<HeroThemeToggle theme={theme} onToggle={onToggleTheme} />}
    />
  );
}
