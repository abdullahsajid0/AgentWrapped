import type { HolderProfile } from '../models/domain';

export function formatCompactTokens(value: number): string {
  const safe = Math.max(0, Math.round(value));
  if (safe >= 1_000_000_000) {
    return `${(safe / 1_000_000_000).toFixed(2)}B`;
  }
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(safe >= 100_000_000 ? 1 : 2)}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(safe >= 100_000 ? 0 : 1)}K`;
  }
  return safe.toLocaleString('en-US');
}

export function formatExactNumber(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}

export function formatCurrencyUsd(value: number): string {
  const safe = Math.max(0, value);
  if (safe >= 1000) {
    return `$${Math.round(safe).toLocaleString('en-US')}`;
  }
  return `$${safe.toFixed(2)}`;
}

export function formatPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12:00 AM';
  if (h < 12) return `${h}:00 AM`;
  if (h === 12) return '12:00 PM';
  return `${h - 12}:00 PM`;
}

export function formatShortDate(isoOrYmd: string): string {
  if (!isoOrYmd) return '—';
  const ymd = isoOrYmd.slice(0, 10);
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return ymd;
  return `${months[monthIdx]} ${day}, ${parts[0]}`;
}

export function sanitizeMrzToken(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '<')
    .replace(/<+/g, '<')
    .replace(/^<|<$/g, '');
}

export function generatePassportNumber(totalTokens: number, recordCount: number, handle: string): string {
  const seed = `${totalTokens}-${recordCount}-${handle.toLowerCase().trim()}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const numeric = String(Math.abs(hash) % 10_000_000).padStart(7, '0');
  return `AG26-${numeric.slice(0, 3)}-${numeric.slice(3)}`;
}

export function buildMrzLines(profile: HolderProfile, passportNumber: string, primaryAgentCode: string): [string, string] {
  const country = sanitizeMrzToken(profile.countryCode || 'DEV').slice(0, 3).padEnd(3, 'X');
  const nameParts = profile.fullName.trim().split(/\s+/).filter(Boolean);
  const surname = sanitizeMrzToken(nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0] || 'BUILDER');
  const given = sanitizeMrzToken(nameParts.length > 1 ? nameParts.slice(0, -1).join('<') : profile.handle || 'AGENT');
  const line1Raw = `P<${country}${surname}<<${given}`;
  const line1 = line1Raw.slice(0, 44).padEnd(44, '<');

  const cleanPass = sanitizeMrzToken(passportNumber).slice(0, 10).padEnd(10, '<');
  const agentTag = sanitizeMrzToken(primaryAgentCode || 'AGV').slice(0, 3).padEnd(3, '<');
  const handleTag = sanitizeMrzToken(profile.handle || 'DEV26').slice(0, 12);
  const line2Raw = `${cleanPass}6${country}2612319${agentTag}<<${handleTag}`;
  const line2 = line2Raw.slice(0, 44).padEnd(44, '<');

  return [line1, line2];
}

export function estimateTokenCostUsd(
  inputTokens: number,
  outputTokens: number,
  cachedTokens: number,
  reasoningTokens: number
): { totalUsd: number; cacheSavingsUsd: number } {
  // Blended 2026 frontier coding model reference rates ($ per 1M tokens)
  const uncachedInput = Math.max(0, inputTokens - cachedTokens);
  const inputRate = 3.0;
  const cachedRate = 0.35;
  const outputRate = 15.0;
  const reasoningRate = 12.0;

  const totalUsd =
    (uncachedInput / 1_000_000) * inputRate +
    (cachedTokens / 1_000_000) * cachedRate +
    (outputTokens / 1_000_000) * outputRate +
    (reasoningTokens / 1_000_000) * reasoningRate;

  const cacheSavingsUsd = (cachedTokens / 1_000_000) * (inputRate - cachedRate);
  return { totalUsd, cacheSavingsUsd };
}
