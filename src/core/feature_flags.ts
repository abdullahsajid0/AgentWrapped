export interface FeatureFlags {
  readonly ENABLE_WRAPPED_STORY: boolean;
  readonly ENABLE_COLLECTOR_SCRIPT: boolean;
  readonly ENABLE_PASSPORT_EXPORT: boolean;
  readonly ENABLE_ACTIVITY_HEATMAP: boolean;
  readonly ENABLE_MANUAL_ENTRY: boolean;
  readonly ENABLE_LEDGER_VIEW: boolean;
}

export const FEATURE_FLAGS: FeatureFlags = {
  ENABLE_WRAPPED_STORY: true,
  ENABLE_COLLECTOR_SCRIPT: true,
  ENABLE_PASSPORT_EXPORT: true,
  ENABLE_ACTIVITY_HEATMAP: true,
  ENABLE_MANUAL_ENTRY: true,
  ENABLE_LEDGER_VIEW: true,
};
