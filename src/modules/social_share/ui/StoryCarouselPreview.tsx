import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AggregatedStats, HolderProfile } from '../../../core/models/domain';
import type { IntegrityReport } from '../../../core/telemetry';
import type { PrintEditionId, SocialFormat } from '../models/types';
import type { WrappedInsights } from '../logic/insightGenerator';
import {
  renderStorySlideCanvas,
  resolveSlidePalette,
  STORY_DECK_SLIDES,
} from '../logic/storyDeckRenderer';

interface StoryCarouselPreviewProps {
  format: SocialFormat;
  edition: PrintEditionId;
  profile: HolderProfile;
  stats: AggregatedStats;
  integrity: IntegrityReport;
  insights: WrappedInsights;
  activeLine: string;
  hideCosts?: boolean;
  activeSlide: number;
  onSlideChange: (index: number) => void;
}

/**
 * Interactive live preview of the exact 8-slide PDF / Carousel PNG deck,
 * styled with the active Print Edition, IDE icons, Builder Grade, and user quote.
 */
export function StoryCarouselPreview({
  format,
  edition,
  profile,
  stats,
  integrity,
  insights,
  activeLine,
  hideCosts = false,
  activeSlide,
  onSlideChange,
}: StoryCarouselPreviewProps) {
  const [previewSrc, setPreviewSrc] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const render = () => {
      const canvas = renderStorySlideCanvas(activeSlide, {
        format,
        edition,
        profile,
        stats,
        integrity,
        insights,
        activeLine,
        hideCosts,
      });
      if (!cancelled) {
        setPreviewSrc(canvas.toDataURL('image/png'));
      }
    };

    render();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) render();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [activeSlide, format, edition, profile, stats, integrity, insights, activeLine, hideCosts]);

  const currentMeta = STORY_DECK_SLIDES[activeSlide] ?? STORY_DECK_SLIDES[0];
  const palette = resolveSlidePalette(edition, currentMeta.variant);
  const isTikTok = format === 'tiktok';
  const isX = format === 'x';

  return (
    <div className="flex w-full flex-col items-center">
      {/* Live canvas preview frame */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-[#DFDBD2] shadow-sm transition-all ${
          isX
            ? 'w-full max-w-[540px]'
            : isTikTok
            ? 'w-full max-w-[270px]'
            : 'w-full max-w-[360px]'
        }`}
        style={{
          aspectRatio: isX ? '1200 / 630' : isTikTok ? '9 / 16' : '4 / 5',
          backgroundColor: palette.bg,
        }}
      >
        {previewSrc ? (
          <img
            src={previewSrc}
            alt={`Slide ${activeSlide + 1} of 8: ${currentMeta.title}`}
            className="h-full w-full object-cover"
          />
        ) : null}
      </div>

      {/* Carousel stepper controls */}
      <div className="mt-4 flex w-full max-w-[380px] items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            onSlideChange((activeSlide - 1 + STORY_DECK_SLIDES.length) % STORY_DECK_SLIDES.length)
          }
          aria-label="Previous carousel slide"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DCD7CE] bg-white text-[#171614] transition-colors hover:bg-[#EFECE5]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center">
          <span className="font-mono text-[11px] font-semibold text-[#171614]">
            {currentMeta.numberLabel} · {currentMeta.title}
          </span>
          <div
            className="mt-1.5 flex items-center gap-1.5"
            role="tablist"
            aria-label="Select carousel slide"
          >
            {STORY_DECK_SLIDES.map((s) => {
              const selected = s.index === activeSlide;
              return (
                <button
                  key={s.slug}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Slide ${s.index + 1}: ${s.title}`}
                  onClick={() => onSlideChange(s.index)}
                  className={`h-2 rounded-full transition-all ${
                    selected ? 'w-5 bg-[#1841C4]' : 'w-2 bg-[#CFCAC0] hover:bg-[#9C968C]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSlideChange((activeSlide + 1) % STORY_DECK_SLIDES.length)}
          aria-label="Next carousel slide"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DCD7CE] bg-white text-[#171614] transition-colors hover:bg-[#EFECE5]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
