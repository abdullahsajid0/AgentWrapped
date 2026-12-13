import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateSessionRecords } from '../../analytics_engine/logic/aggregator';
import { buildIntegrityReport } from '../../../core/telemetry';
import { createDemoBundle, DEFAULT_HOLDER_PROFILE } from '../../log_ingestion/data/demoDatasets';
import { buildWrappedInsights } from './insightGenerator';

test('buildWrappedInsights computes Builder Grade, 5 personalized meme lines, EST. LOC, and respects hideCosts', () => {
  const { records } = createDemoBundle('multi-agent');
  const stats = aggregateSessionRecords(records, DEFAULT_HOLDER_PROFILE);
  const integrity = buildIntegrityReport(records, stats.longestStreakDays);

  const visible = buildWrappedInsights(stats, integrity, false);
  assert.equal(visible.editionMasthead, '2026 Year in Code');
  assert.ok(['S+', 'S', 'A+', 'A', 'B+'].includes(visible.builderGrade), 'should compute valid Builder Grade');
  assert.equal(visible.memeLines.length, 5, 'should provide 5 tailored shuffleable meme lines');
  assert.ok(visible.memeLines[0].includes('lines of code'), 'first meme line should reference generated LOC');
  assert.ok(visible.estimatedLinesOfCode > 0, 'should estimate generated LOC from output tokens');
  assert.ok(visible.efficiencySentence.includes('$'), 'should include savings estimate when hideCosts is false');

  const redacted = buildWrappedInsights(stats, integrity, true);
  assert.ok(!redacted.efficiencySentence.includes('$'), 'must omit dollar amounts when hideCosts is true');
  assert.ok(redacted.efficiencySentence.includes('lines generated'), 'redacted line should highlight lines generated');
});
