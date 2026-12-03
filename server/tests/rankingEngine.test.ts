import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase } from '../src/db/database.js';
import { GitHotRepository } from '../src/db/repository.js';
import type { GitHubClient, GitHubSearchRepoItem } from '../src/services/githubClient.js';
import { RankingEngine } from '../src/services/rankingEngine.js';
import { SseHub } from '../src/services/sseHub.js';

function makeGhRepo(
  fullName: string,
  stars: number,
  createdAt: string,
  pushedAt = '2026-12-01T08:00:00Z',
): GitHubSearchRepoItem {
  const [owner, name] = fullName.split('/');
  return {
    id: Math.floor(Math.random() * 100000),
    full_name: fullName,
    name,
    owner: { login: owner, avatar_url: `https://avatars.githubusercontent.com/${owner}` },
    html_url: `https://github.com/${fullName}`,
    homepage: null,
    description: `Mock repo ${fullName}`,
    language: 'TypeScript',
    topics: ['ai'],
    license: { spdx_id: 'MIT', name: 'MIT License' },
    created_at: createdAt,
    pushed_at: pushedAt,
    stargazers_count: stars,
    forks_count: Math.floor(stars / 8),
    open_issues_count: 3,
  };
}

test('RankingEngine handles fallback, local star delta, MTD Day-1 supplement, and Sunday dual views', async () => {
  const db = createDatabase(':memory:');
  const repo = new GitHotRepository(db);
  const sseHub = new SseHub();

  // Seed historical star record for an established repo from yesterday
  repo.upsertRepository({
    full_name: 'established/hot-lib',
    owner_login: 'established',
    name: 'hot-lib',
    html_url: 'https://github.com/established/hot-lib',
    stars_latest: 10000,
    forks_latest: 1000,
  });
  repo.recordStarHistory('established/hot-lib', '2026-11-30', 10000, 1000);

  // Seed prior daily_growth snapshot on 2026-11-30 to verify prev_rank
  repo.createSnapshot(
    {
      category: 'daily_growth',
      snapshot_date: '2026-11-30',
      period_start: '2026-11-29',
      period_end: '2026-11-29',
      data_source: 'api+delta',
      trigger_type: 'scheduled',
    },
    [
      {
        repo: {
          full_name: 'established/hot-lib',
          owner_login: 'established',
          name: 'hot-lib',
          html_url: 'https://github.com/established/hot-lib',
          stars_latest: 10000,
          forks_latest: 1000,
        },
        rank: 3,
        prev_rank: null,
        stars_total: 10000,
        stars_delta: 200,
        forks_total: 1000,
        metric_label: '昨日新增',
        score: 200,
      },
    ],
  );

  // Mock GitHubClient
  const mockGithub = {
    getRateLimit: () => ({
      limit: 60,
      remaining: 55,
      resetAt: null,
      searchLimit: 10,
      searchRemaining: 8,
      searchResetAt: null,
      authenticated: false,
    }),
    searchRepositories: async (q: string) => {
      if (q.includes('stars:>50000')) {
        return Array.from({ length: 10 }).map((_, idx) =>
          makeGhRepo(`global/top-${idx + 1}`, 200000 - idx * 5000, '2018-01-01T00:00:00Z'),
        );
      }
      if (q.includes('pushed:>=2026-11-30')) {
        return [makeGhRepo('established/hot-lib', 11500, '2024-05-01T00:00:00Z')];
      }
      if (q === 'created:>=2026-12-01') {
        // Simulate 1st of the month having only 2 new repos
        return [
          makeGhRepo('new/day1-a', 320, '2026-12-01T02:00:00Z'),
          makeGhRepo('new/day1-b', 180, '2026-12-01T03:00:00Z'),
        ];
      }
      // Supplemental / 3-day burst query
      return Array.from({ length: 12 }).map((_, idx) =>
        makeGhRepo(`burst/repo-${idx + 1}`, 900 - idx * 40, '2026-11-29T12:00:00Z'),
      );
    },
  } as unknown as GitHubClient;

  const engine = new RankingEngine(repo, mockGithub, sseHub, {
    fetchTrendingFn: async () => null, // force fallback
  });

  const now = new Date('2026-12-01T09:00:00+08:00');
  const dailySnap = await engine.runDailyGrowth('manual', now);
  assert.equal(dailySnap.data_source, 'api+delta');
  assert.equal(dailySnap.items.length, 10);
  // established/hot-lib gained 11500 - 10000 = 1500 stars -> should be rank #1 with prev_rank 3!
  assert.equal(dailySnap.items[0].repo_full_name, 'established/hot-lib');
  assert.equal(dailySnap.items[0].stars_delta, 1500);
  assert.equal(dailySnap.items[0].prev_rank, 3);

  const mtdSnap = await engine.runMtdGrowth('manual', now);
  assert.equal(mtdSnap.items.length, 10);
  assert.match(mtdSnap.summary_note ?? '', /月初首日/);

  const sundayRes = await engine.runSundayTop('manual', now);
  assert.equal(sundayRes.monthlyRising.items.length, 10);
  assert.equal(sundayRes.globalTop.items.length, 10);
  assert.equal(sundayRes.globalTop.items[0].repo_full_name, 'global/top-1');

  sseHub.close();
  db.close();
});
