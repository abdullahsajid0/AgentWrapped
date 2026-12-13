import { useEffect, useRef, useState } from 'react';
import type { AggregatedStats, HolderProfile } from '../../../core/models/domain';
import { buildShareableTextSummary, renderPassportCardToCanvas } from '../logic/cardRenderer';
import { X, Download, Copy, Check, FileJson } from 'lucide-react';

interface ExportModalProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  onClose: () => void;
}

export function ExportModal({ profile, stats, onClose }: ExportModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPassportCardToCanvas(canvas, profile, stats);
  }, [profile, stats]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentpass-2026-${profile.handle}.png`;
    a.click();
  };

  const handleCopySummary = async () => {
    const summary = buildShareableTextSummary(profile, stats);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2200);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      edition: 'AgentPass 2026',
      holder: {
        fullName: profile.fullName,
        handle: profile.handle,
        homeCity: profile.homeCity,
        primaryStack: profile.primaryStack,
      },
      summary: {
        passportNumber: stats.passportNumber,
        archetype: stats.archetype.title,
        totalTokens: stats.totalTokens,
        inputTokens: stats.inputTokens,
        outputTokens: stats.outputTokens,
        cachedTokens: stats.cachedTokens,
        reasoningTokens: stats.reasoningTokens,
        cacheHitRatePct: Number(stats.cacheHitRatePct.toFixed(2)),
        activeDays: stats.activeDays,
        longestStreakDays: stats.longestStreakDays,
        agents: stats.agents,
        models: stats.models,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentpass-2026-${profile.handle}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-stone-300 bg-[#F7F4EE] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="export-modal-title" className="font-serif text-xl font-medium text-[#181715]">
              Export Your 2026 Agent Passport
            </h2>
            <p className="text-xs text-stone-500">
              Rendered locally on HTML5 Canvas (1200 × 675 PNG) · Zero server upload
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-md p-2 text-stone-500 hover:bg-stone-200/70 hover:text-[#181715]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <div className="overflow-hidden rounded-lg border border-stone-300 bg-stone-100">
            <canvas
              ref={canvasRef}
              data-testid="passport-export-canvas"
              className="block h-auto w-full"
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#1B365D] px-5 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download PNG Card</span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500"
              >
                {copiedText ? (
                  <>
                    <Check className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
                    <span>Summary Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy Text Summary</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500"
              >
                <FileJson className="h-4 w-4" aria-hidden="true" />
                <span>Download JSON</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-xs font-medium text-stone-600 hover:text-[#181715]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
