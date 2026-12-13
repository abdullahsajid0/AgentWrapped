/**
 * Embedded offline pricing snapshot (LiteLLM / models.dev Q4 2026 baseline)
 * with automated rate-sanity bounds and clean product name normalization.
 * All USD values are presented explicitly as "API-Equivalent Value".
 */

export interface ModelPricing {
  readonly productName: string;
  readonly inputPerMillion: number;
  readonly outputPerMillion: number;
  readonly cacheReadPerMillion: number;
  readonly cacheWritePerMillion: number;
}

const MODEL_PRICING_TABLE: ReadonlyArray<{ pattern: RegExp; pricing: ModelPricing }> = [
  {
    pattern: /claude.*opus.*4[.-]?7/i,
    pricing: {
      productName: 'Claude Opus 4.7',
      inputPerMillion: 15.0,
      outputPerMillion: 75.0,
      cacheReadPerMillion: 1.5,
      cacheWritePerMillion: 18.75,
    },
  },
  {
    pattern: /claude.*opus.*4[.-]?6|claude.*opus/i,
    pricing: {
      productName: 'Claude Opus 4.6',
      inputPerMillion: 15.0,
      outputPerMillion: 75.0,
      cacheReadPerMillion: 1.5,
      cacheWritePerMillion: 18.75,
    },
  },
  {
    pattern: /claude.*sonnet.*4[.-]?6/i,
    pricing: {
      productName: 'Claude Sonnet 4.6',
      inputPerMillion: 3.0,
      outputPerMillion: 15.0,
      cacheReadPerMillion: 0.3,
      cacheWritePerMillion: 3.75,
    },
  },
  {
    pattern: /claude.*sonnet.*4[.-]?5|claude.*sonnet/i,
    pricing: {
      productName: 'Claude Sonnet 4.5',
      inputPerMillion: 3.0,
      outputPerMillion: 15.0,
      cacheReadPerMillion: 0.3,
      cacheWritePerMillion: 3.75,
    },
  },
  {
    pattern: /claude.*haiku/i,
    pricing: {
      productName: 'Claude Haiku 4.5',
      inputPerMillion: 0.8,
      outputPerMillion: 4.0,
      cacheReadPerMillion: 0.08,
      cacheWritePerMillion: 1.0,
    },
  },
  {
    pattern: /gpt-5\.3-codex|codex/i,
    pricing: {
      productName: 'GPT-5.3 Codex',
      inputPerMillion: 2.5,
      outputPerMillion: 10.0,
      cacheReadPerMillion: 0.625,
      cacheWritePerMillion: 2.5,
    },
  },
  {
    pattern: /gpt-5|o3|o4-mini/i,
    pricing: {
      productName: 'GPT-5.2',
      inputPerMillion: 2.5,
      outputPerMillion: 10.0,
      cacheReadPerMillion: 0.625,
      cacheWritePerMillion: 2.5,
    },
  },
  {
    pattern: /gemini.*3\.1.*pro|gemini.*2\.5.*pro|gemini.*pro/i,
    pricing: {
      productName: 'Gemini 3.1 Pro',
      inputPerMillion: 2.0,
      outputPerMillion: 12.0,
      cacheReadPerMillion: 0.2,
      cacheWritePerMillion: 2.0,
    },
  },
  {
    pattern: /gemini.*3.*flash|gemini.*flash/i,
    pricing: {
      productName: 'Gemini 3 Flash',
      inputPerMillion: 0.3,
      outputPerMillion: 1.2,
      cacheReadPerMillion: 0.03,
      cacheWritePerMillion: 0.3,
    },
  },
  {
    pattern: /deepseek/i,
    pricing: {
      productName: 'DeepSeek R1',
      inputPerMillion: 0.55,
      outputPerMillion: 2.19,
      cacheReadPerMillion: 0.14,
      cacheWritePerMillion: 0.55,
    },
  },
  {
    pattern: /qwen/i,
    pricing: {
      productName: 'Qwen 3 Coder',
      inputPerMillion: 0.4,
      outputPerMillion: 1.6,
      cacheReadPerMillion: 0.1,
      cacheWritePerMillion: 0.4,
    },
  },
];

const DEFAULT_PRICING: ModelPricing = {
  productName: 'General Frontier Model',
  inputPerMillion: 2.5,
  outputPerMillion: 10.0,
  cacheReadPerMillion: 0.25,
  cacheWritePerMillion: 3.125,
};

export function resolveModelPricing(rawModelId: string): ModelPricing {
  const cleaned = rawModelId.trim();
  for (const entry of MODEL_PRICING_TABLE) {
    if (entry.pattern.test(cleaned)) {
      return entry.pricing;
    }
  }
  return {
    ...DEFAULT_PRICING,
    productName: cleanModelDisplayName(cleaned),
  };
}

/**
 * Converts noisy API snapshot IDs (e.g. "claude-sonnet-4-6-20260514" or "models/gemini-3.1-pro-preview")
 * into clean human product names.
 */
export function cleanModelDisplayName(rawModelId: string): string {
  const cleaned = rawModelId.trim();
  if (!cleaned) return 'Unknown Model';

  for (const entry of MODEL_PRICING_TABLE) {
    if (entry.pattern.test(cleaned)) {
      return entry.pricing.productName;
    }
  }

  const stripped = cleaned
    .replace(/^models\//i, '')
    .replace(/^anthropic\//i, '')
    .replace(/^openai\//i, '')
    .replace(/^google\//i, '')
    .replace(/-\d{8}$/, '')
    .replace(/-preview$/i, '')
    .replace(/-latest$/i, '');

  return stripped
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' ');
}

/**
 * Computes API-equivalent cost and exact dollar savings from prompt caching.
 * Inputs MUST be normalized: freshInputTokens excludes cacheReadTokens and cacheCreateTokens.
 */
export function computeApiEquivalentCost(params: {
  model: string;
  freshInputTokens: number;
  cacheReadTokens: number;
  cacheCreateTokens: number;
  outputTokens: number;
}): { costUsd: number; cacheSavingsUsd: number } {
  const p = resolveModelPricing(params.model);
  const freshIn = Math.max(0, params.freshInputTokens);
  const cacheRead = Math.max(0, params.cacheReadTokens);
  const cacheCreate = Math.max(0, params.cacheCreateTokens);
  const out = Math.max(0, params.outputTokens);

  const costUsd =
    (freshIn * p.inputPerMillion +
      cacheRead * p.cacheReadPerMillion +
      cacheCreate * p.cacheWritePerMillion +
      out * p.outputPerMillion) /
    1_000_000;

  const cacheSavingsUsd =
    (cacheRead * Math.max(0, p.inputPerMillion - p.cacheReadPerMillion)) / 1_000_000;

  return { costUsd, cacheSavingsUsd };
}

/**
 * Sanity check for embedded pricing table to prevent upstream 10x pricing regressions.
 */
export function validatePricingTableSanity(): boolean {
  return MODEL_PRICING_TABLE.every(
    ({ pricing }) =>
      pricing.inputPerMillion > 0 &&
      pricing.inputPerMillion <= 100 &&
      pricing.outputPerMillion >= pricing.inputPerMillion &&
      pricing.outputPerMillion <= 300 &&
      pricing.cacheReadPerMillion <= pricing.inputPerMillion
  );
}
