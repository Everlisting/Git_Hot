import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../src/app.js';

test('Express REST API and SSE endpoint work end-to-end', async () => {
  const ctx = createApp({
    dbPath: ':memory:',
    startScheduler: false,
    autoBootstrap: false,
  });

  // Seed one snapshot so dashboard & export return real records
  ctx.repo.createSnapshot(
    {
      category: 'daily_growth',
      snapshot_date: '2026-12-01',
      period_start: '2026-11-30',
      period_end: '2026-11-30',
      data_source: 'api+delta',
      trigger_type: 'manual',
    },
    [
      {
        repo: {
          full_name: 'demo/radar',
          owner_login: 'demo',
          name: 'radar',
          html_url: 'https://github.com/demo/radar',
          description: 'Real-time repo tracker',
          language: 'TypeScript',
          topics: ['radar'],
          stars_latest: 2500,
          forks_latest: 300,
        },
        rank: 1,
        prev_rank: null,
        stars_total: 2500,
        stars_delta: 450,
        forks_total: 300,
        metric_label: '昨日新增',
        score: 450,
      },
    ],
  );

  const server = ctx.app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Dashboard latest
    const dashRes = await fetch(`${baseUrl}/api/dashboard/latest`);
    assert.equal(dashRes.status, 200);
    const dashData = (await dashRes.json()) as {
      snapshots: { daily_growth: { items: Array<{ repo_full_name: string }> } };
      stats: { totalSnapshots: number };
    };
    assert.equal(dashData.stats.totalSnapshots, 1);
    assert.equal(dashData.snapshots.daily_growth.items[0].repo_full_name, 'demo/radar');

    // 2. Settings PUT + GET masking
    const putRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        github_token: 'ghp_1234567890abcdef',
        daily_cron: '0 8 * * *',
      }),
    });
    assert.equal(putRes.status, 200);
    const putData = (await putRes.json()) as {
      settings: { has_github_token: boolean; github_token_masked: string; daily_cron: string };
    };
    assert.equal(putData.settings.has_github_token, true);
    assert.match(putData.settings.github_token_masked, /••••/);
    assert.equal(putData.settings.daily_cron, '0 8 * * *');

    // 3. Markdown export
    const exportRes = await fetch(`${baseUrl}/api/export?format=markdown`);
    assert.equal(exportRes.status, 200);
    const mdText = await exportRes.text();
    assert.match(mdText, /demo\/radar/);
    assert.match(mdText, /昨日 Star 增长热度 Top 10/);

    // 4. Settings validation & unknown API 404
    const badTzRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timezone: 'Mars/Olympus_Mons' }),
    });
    assert.equal(badTzRes.status, 400);

    const badProxyRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ http_proxy: '127.0.0.1:7890' }),
    });
    assert.equal(badProxyRes.status, 400);

    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-route`);
    assert.equal(notFoundRes.status, 404);
    const notFoundBody = (await notFoundRes.json()) as { error?: string };
    assert.ok(notFoundBody.error);

    // 5. SSE connected event stream
    const sseChunk = await new Promise<string>((resolve, reject) => {
      const req = http.get(`${baseUrl}/api/events`, (res) => {
        assert.equal(res.statusCode, 200);
        assert.match(res.headers['content-type'] ?? '', /text\/event-stream/);
        res.setEncoding('utf8');
        let buf = '';
        res.on('data', (chunk: string) => {
          buf += chunk;
          if (buf.includes('event: connected')) {
            req.destroy();
            resolve(buf);
          }
        });
      });
      req.on('error', (err) => {
        if ((err as NodeJS.ErrnoException).code !== 'ECONNRESET') {
          reject(err);
        }
      });
      setTimeout(() => {
        req.destroy();
        reject(new Error('SSE timeout'));
      }, 3000);
    });
    assert.match(sseChunk, /event: connected/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    ctx.close();
  }
});
