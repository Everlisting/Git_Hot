import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS } from '../src/config.js';
import { createDatabase } from '../src/db/database.js';
import { GitHotRepository } from '../src/db/repository.js';
import type { SnapshotItemInput } from '../src/types/models.js';

function makeItem(
  fullName: string,
  rank: number,
  starsTotal: number,
  starsDelta: number,
  prevRank: number | null = null,
  language = 'TypeScript',
): SnapshotItemInput {
  const [owner, name] = fullName.split('/');
  return {
    repo: {
      full_name: fullName,
      owner_login: owner,
      name,
      html_url: `https://github.com/${fullName}`,
      description: `Description for ${fullName}`,
      language,
      topics: ['ai', 'tooling'],
      stars_latest: starsTotal,
      forks_latest: Math.floor(starsTotal / 10),
    },
    rank,
    prev_rank: prevRank,
    stars_total: starsTotal,
    stars_delta: starsDelta,
    forks_total: Math.floor(starsTotal / 10),
    metric_label: '昨日新增',
    score: starsDelta,
  };
}

test('SQLite repository persists snapshots, history dates, diffs, and repo search', () => {
  const db = createDatabase(':memory:');
  const repo = new GitHotRepository(db);

  // Create Day 1 snapshot
  const snap1 = repo.createSnapshot(
    {
      category: 'daily_growth',
      snapshot_date: '2026-11-30',
      period_start: '2026-11-29',
      period_end: '2026-11-29',
      data_source: 'api+delta',
      trigger_type: 'scheduled',
    },
    [
      makeItem('acme/alpha', 1, 1200, 400, null, 'TypeScript'),
      makeItem('acme/beta', 2, 900, 250, null, 'Rust'),
    ],
  );
  assert.equal(snap1.items.length, 2);
  assert.equal(snap1.items[0].rank, 1);

  // Create Day 2 snapshot with rank shift and new entrant
  const snap2 = repo.createSnapshot(
    {
      category: 'daily_growth',
      snapshot_date: '2026-12-01',
      period_start: '2026-11-30',
      period_end: '2026-11-30',
      data_source: 'api+delta',
      trigger_type: 'manual',
    },
    [
      makeItem('acme/beta', 1, 1500, 600, 2, 'Rust'),
      makeItem('acme/gamma', 2, 500, 500, null, 'Python'),
    ],
  );
  assert.equal(snap2.items[0].prev_rank, 2);
  assert.equal(snap2.items[0].sparkline.length, 2);

  // Check listHistoryDates
  const dates = repo.listHistoryDates('daily_growth');
  assert.deepEqual(dates.byCategory.daily_growth, ['2026-12-01', '2026-11-30']);

  // Check compareSnapshots
  const diff = repo.compareSnapshots('daily_growth', '2026-11-30', '2026-12-01');
  assert.equal(diff.entered.length, 1);
  assert.equal(diff.entered[0].repo_full_name, 'acme/gamma');
  assert.equal(diff.stayed.length, 1);
  assert.equal(diff.stayed[0].repo_full_name, 'acme/beta');
  assert.equal(diff.stayed[0].rankDiff, 1); // moved from #2 to #1
  assert.equal(diff.dropped.length, 1);
  assert.equal(diff.dropped[0].repo_full_name, 'acme/alpha');

  // Check searchHistoricalRepos
  const searchRes = repo.searchHistoricalRepos({ q: 'beta' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].appearances_count, 2);
  assert.equal(searchRes[0].best_rank, 1);

  // Check settings persistence
  const updated = repo.saveSettings(
    { daily_cron: '15 8 * * *', ai_enabled: true },
    DEFAULT_SETTINGS,
  );
  assert.equal(updated.daily_cron, '15 8 * * *');
  assert.equal(updated.ai_enabled, true);

  db.close();
});
