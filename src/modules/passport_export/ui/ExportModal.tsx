import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileText, FolderArchive, X } from 'lucide-react';
import type { AggregatedStats, HolderProfile, SessionRecord } from '../../../core/models/domain';
import { buildIntegrityReport } from '../../../core/telemetry';
import {
  buildSocialCaption,
  buildWrappedInsights,
  exportCarouselZipPack,
  exportStoryDeckPdf,
  PRINT_EDITIONS,
  renderSocialPosterDataUrl,
  SOCIAL_FORMATS,
  type PrintEditionId,
  type SocialFormat,
} from '../../social_share';

interface ExportModalProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  records: readonly SessionRecord[];
  hideCosts?: boolean;
  onClose: () => void;
}

export function ExportModal({
  profile,
  stats,
  records,
  hideCosts = false,
  onClose,
}: ExportModalProps) {
  const [format, setFormat] = useState<SocialFormat>('linkedin');
  const [edition, setEdition] = useState<PrintEditionId>('cobalt');
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Progressive-enhancement light-dismiss fallback where <dialog closedby> is unsupported (e.g. Safari)
    let cleanupBackdrop: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupBackdrop?.();
    };
  }, [onClose]);

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  const insights = useMemo(
    () => buildWrappedInsights(stats, integrity, hideCosts),
    [stats, integrity, hideCosts]
  );

  const activeSpec = SOCIAL_FORMATS.find((f) => f.id === format) ?? SOCIAL_FORMATS[1];

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleDownloadPng = () => {
    const url = renderSocialPosterDataUrl({
      format,
      edition,
      profile,
      stats,
      activeDays: integrity.deduplicatedActiveDays,
      cacheHitRatePct: integrity.cleanCacheHitRatePct,
      archetypeTitle: integrity.archetype.title,
      insights,
    });
    if (!url) return;
    const handleSlug = (profile.handle || '2026').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentwrapped-2026-${handleSlug}-${activeSpec.filenameTag}.png`;
    a.click();
    flashStatus(`Downloaded ${activeSpec.shortLabel} poster PNG`);
  };

  const handleDownloadFullPdf = () => {
    const res = exportStoryDeckPdf({
      format,
      edition,
      profile,
      stats,
      integrity,
      insights,
      hideCosts,
    });
    flashStatus(`Downloaded ${res.pageCount}-page Story PDF (${activeSpec.shortLabel})`);
  };

  const handleDownloadCarouselZip = () => {
    const res = exportCarouselZipPack({
      format,
      edition,
      profile,
      stats,
      integrity,
      insights,
      hideCosts,
    });
    flashStatus(`Downloaded ${res.slideCount}-slide PNG Carousel (.zip)`);
  };

  const handleCopyCaption = async () => {
    const caption = buildSocialCaption({
      format,
      stats,
      activeDays: integrity.deduplicatedActiveDays,
      cacheHitRatePct: integrity.cleanCacheHitRatePct,
      archetypeTitle: integrity.archetype.title,
      isCarousel: true,
      customLine: insights.usageSummaryLine,
      builderGrade: insights.builderGrade,
    });
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="export-modal-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[#E2DDD4] bg-[#FAF8F4] p-0 text-[#171614] shadow-xl"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#6B665E]">
              100% On-Device Export · Single Card, Full Story PDF, or Carousel
            </p>
            <h1
              id="export-modal-title"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-[#171614]"
            >
              Export for TikTok, LinkedIn, or X
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close export studio"
            className="rounded-lg p-2 text-[#6B665E] transition-colors hover:bg-[#EAE5DC] hover:text-[#171614]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Platform selector */}
        <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-[#EAE5DC] p-1">
          {SOCIAL_FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                format === f.id
                  ? 'bg-white text-[#171614] shadow-xs'
                  : 'text-[#6B665E] hover:text-[#171614]'
              }`}
            >
              {f.shortLabel}
            </button>
          ))}
        </div>

        {/* Print edition selector */}
        <div className="mt-5">
          <p className="text-xs text-[#6B665E]">Print Edition Palette</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(PRINT_EDITIONS) as PrintEditionId[]).map((id) => {
              const ed = PRINT_EDITIONS[id];
              const active = edition === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEdition(id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#171614] bg-white text-[#171614]'
                      : 'border-[#E2DDD4] bg-[#F2EFE9] text-[#57534E] hover:text-[#171614]'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: ed.swatch }}
                  />
                  <span>{ed.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Export actions: Full Story PDF, Carousel ZIP Pack, Single Poster PNG, Copy Caption */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={handleDownloadFullPdf}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1841C4] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#13349F]"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>
              Download Full 8-Slide Story PDF ({activeSpec.shortLabel})
            </span>
          </button>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadCarouselZip}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#171614] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F2D29] whitespace-nowrap"
            >
              <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>8-Slide Carousel (.zip)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#DCD7CE] bg-white px-4 py-2.5 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Single Poster PNG</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyCaption()}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCD7CE] bg-[#F2EFE9] px-5 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#E7E2D8]"
          >
            {copiedCaption ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                <span>Ready-to-Post Caption Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy {activeSpec.label} Caption</span>
              </>
            )}
          </button>
        </div>

        {statusMessage && (
          <p className="mt-3 text-center font-mono text-xs text-[#126E4D]" role="status">
            {statusMessage}
          </p>
        )}
      </div>
    </dialog>
  );
}
