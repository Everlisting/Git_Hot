import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS } from '../src/config.js';
import {
  computeSourceHash,
  summarizeRepoZhDetailed,
} from '../src/services/aiSummarizer.js';
import type { AppSettings } from '../src/types/models.js';

test('computeSourceHash is deterministic and summarizeRepoZhDetailed respects cache and config guards', async () => {
  const h1 = computeSourceHash('Fast tool', 'Details');
  const h2 = computeSourceHash('Fast tool', 'Details');
  const h3 = computeSourceHash('Fast tool v2', 'Details');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);

  const disabledRes = await summarizeRepoZhDetailed(
    {
      full_name: 'demo/tool',
      description: 'Fast tool',
      readme_excerpt: 'Details',
      topics: ['cli'],
      language: 'Rust',
      ai_summary_zh: null,
      ai_summary_source_hash: null,
    },
    { ...DEFAULT_SETTINGS, ai_enabled: false },
  );
  assert.equal(disabledRes.ok, false);
  if (!disabledRes.ok) {
    assert.match(disabledRes.error, /未开启/);
  }

  const missingKeyRes = await summarizeRepoZhDetailed(
    {
      full_name: 'demo/tool',
      description: 'Fast tool',
      readme_excerpt: 'Details',
      topics: ['cli'],
      language: 'Rust',
      ai_summary_zh: null,
      ai_summary_source_hash: null,
    },
    { ...DEFAULT_SETTINGS, ai_enabled: true, ai_api_key: '' },
  );
  assert.equal(missingKeyRes.ok, false);
  if (!missingKeyRes.ok) {
    assert.match(missingKeyRes.error, /缺少/);
  }

  // Cache hit should return cached summary without making any network call
  const cachedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ai_enabled: true,
    ai_api_key: 'sk-dummy',
    ai_api_base_url: 'http://127.0.0.1:9/invalid',
  };
  const cachedRes = await summarizeRepoZhDetailed(
    {
      full_name: 'demo/tool',
      description: 'Fast tool',
      readme_excerpt: 'Details',
      topics: ['cli'],
      language: 'Rust',
      ai_summary_zh: '快速的命令行工具。',
      ai_summary_source_hash: h1,
    },
    cachedSettings,
    false,
  );
  assert.equal(cachedRes.ok, true);
  if (cachedRes.ok) {
    assert.equal(cachedRes.summaryZh, '快速的命令行工具。');
    assert.equal(cachedRes.sourceHash, h1);
  }
});
