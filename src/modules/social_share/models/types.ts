import type { SculptureTheme } from '../../../core/ui/GenerativeSignature';

export type SocialFormat = 'tiktok' | 'linkedin' | 'x';
export type PrintEditionId = 'cobalt' | 'marigold' | 'forest' | 'ivory';

export interface SocialFormatSpec {
  readonly id: SocialFormat;
  readonly label: string;
  readonly shortLabel: string;
  readonly ratioLabel: string;
  readonly width: number;
  readonly height: number;
  readonly filenameTag: string;
}

export const SOCIAL_FORMATS: readonly SocialFormatSpec[] = [
  {
    id: 'tiktok',
    label: 'TikTok / Reels',
    shortLabel: 'TikTok 9:16',
    ratioLabel: '1080×1920',
    width: 1080,
    height: 1920,
    filenameTag: 'tiktok-story',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn Post',
    shortLabel: 'LinkedIn 4:5',
    ratioLabel: '1080×1350',
    width: 1080,
    height: 1350,
    filenameTag: 'linkedin-post',
  },
  {
    id: 'x',
    label: 'X / Share Card',
    shortLabel: 'X 16:9',
    ratioLabel: '1200×630',
    width: 1200,
    height: 630,
    filenameTag: 'x-card',
  },
] as const;

export interface PrintEdition {
  readonly id: PrintEditionId;
  readonly label: string;
  readonly swatch: string;
  readonly bg: string;
  readonly ink: string;
  readonly mutedInk: string;
  readonly accent: string;
  readonly accentAlt: string;
  readonly surfaceTint: string;
  readonly border: string;
  readonly sculpture: SculptureTheme;
}

export const PRINT_EDITIONS: Record<PrintEditionId, PrintEdition> = {
  cobalt: {
    id: 'cobalt',
    label: 'Ultramarine',
    swatch: '#1841C4',
    bg: '#1841C4',
    ink: '#FFFFFF',
    mutedInk: 'rgba(255,255,255,0.74)',
    accent: '#FFD147',
    accentAlt: '#FF6B4A',
    surfaceTint: 'rgba(255,255,255,0.1)',
    border: 'rgba(255,255,255,0.18)',
    sculpture: {
      surfaceBg: '#1841C4',
      primaryInk: '#FFFFFF',
      secondaryInk: 'rgba(255,255,255,0.65)',
      accent: '#FFD147',
      accentAlt: '#FF6B4A',
    },
  },
  marigold: {
    id: 'marigold',
    label: 'Sunprint',
    swatch: '#F5B82E',
    bg: '#F5B82E',
    ink: '#171614',
    mutedInk: 'rgba(23,22,20,0.68)',
    accent: '#D9381E',
    accentAlt: '#1841C4',
    surfaceTint: 'rgba(23,22,20,0.07)',
    border: 'rgba(23,22,20,0.16)',
    sculpture: {
      surfaceBg: '#F5B82E',
      primaryInk: '#171614',
      secondaryInk: 'rgba(23,22,20,0.55)',
      accent: '#D9381E',
      accentAlt: '#1841C4',
    },
  },
  forest: {
    id: 'forest',
    label: 'Botanical',
    swatch: '#124734',
    bg: '#124734',
    ink: '#F7F5F0',
    mutedInk: 'rgba(247,245,240,0.74)',
    accent: '#CBEF68',
    accentAlt: '#F5B82E',
    surfaceTint: 'rgba(247,245,240,0.09)',
    border: 'rgba(247,245,240,0.18)',
    sculpture: {
      surfaceBg: '#124734',
      primaryInk: '#F7F5F0',
      secondaryInk: 'rgba(247,245,240,0.6)',
      accent: '#CBEF68',
      accentAlt: '#F5B82E',
    },
  },
  ivory: {
    id: 'ivory',
    label: 'Broadsheet',
    swatch: '#FFFFFF',
    bg: '#FFFFFF',
    ink: '#171614',
    mutedInk: '#635E57',
    accent: '#E03E26',
    accentAlt: '#1841C4',
    surfaceTint: '#F4F1EA',
    border: '#DFDBD2',
    sculpture: {
      surfaceBg: '#FFFFFF',
      primaryInk: '#171614',
      secondaryInk: '#635E57',
      accent: '#E03E26',
      accentAlt: '#1841C4',
    },
  },
};
