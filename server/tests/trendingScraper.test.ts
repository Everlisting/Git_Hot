import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTrendingHtml } from '../src/services/trendingScraper.js';

const DAILY_FIXTURE = `
<html>
  <body>
    <article class="Box-row">
      <h2 class="h3 lh-condensed">
        <a href="/vercel/ai">vercel / ai</a>
      </h2>
      <p class="col-9 color-fg-muted my-1 pr-4">
        Build AI-powered applications with React, Svelte, Vue, and Solid.
      </p>
      <div class="f6 color-fg-muted mt-2">
        <span itemprop="programmingLanguage">TypeScript</span>
        <a class="Link--muted" href="/vercel/ai/stargazers">14,520</a>
        <a class="Link--muted" href="/vercel/ai/forks">2,110</a>
        <span class="d-inline-block float-sm-right">1,234 stars today</span>
      </div>
    </article>
    <article class="Box-row">
      <h2 class="h3 lh-condensed">
        <a href="/astral-sh/uv">astral-sh / uv</a>
      </h2>
      <div class="f6 color-fg-muted mt-2">
        <a class="Link--muted" href="/astral-sh/uv/stargazers">45,100</a>
        <span class="d-inline-block float-sm-right">890 stars today</span>
      </div>
    </article>
  </body>
</html>
`;

const MONTHLY_FIXTURE = `
<html>
  <body>
    <article class="Box-row">
      <h2 class="h3 lh-condensed">
        <a href="/deepseek-ai/DeepSeek-R1">deepseek-ai / DeepSeek-R1</a>
      </h2>
      <p>Reasoning model suite.</p>
      <div class="f6">
        <span itemprop="programmingLanguage">Python</span>
        <a class="Link--muted" href="/deepseek-ai/DeepSeek-R1/stargazers">82,400</a>
        <a class="Link--muted" href="/deepseek-ai/DeepSeek-R1/forks">12,300</a>
        <span class="d-inline-block float-sm-right">21,500 stars this month</span>
      </div>
    </article>
  </body>
</html>
`;

test('parseTrendingHtml extracts daily and monthly trending repositories accurately', () => {
  const daily = parseTrendingHtml(DAILY_FIXTURE, 'daily');
  assert.equal(daily.length, 2);

  assert.equal(daily[0].full_name, 'vercel/ai');
  assert.equal(daily[0].language, 'TypeScript');
  assert.equal(daily[0].stars_total, 14520);
  assert.equal(daily[0].forks_total, 2110);
  assert.equal(daily[0].stars_period, 1234);
  assert.match(daily[0].description ?? '', /AI-powered/);

  // Missing description and language handled gracefully
  assert.equal(daily[1].full_name, 'astral-sh/uv');
  assert.equal(daily[1].description, null);
  assert.equal(daily[1].language, null);
  assert.equal(daily[1].stars_period, 890);

  const monthly = parseTrendingHtml(MONTHLY_FIXTURE, 'monthly');
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].full_name, 'deepseek-ai/DeepSeek-R1');
  assert.equal(monthly[0].stars_period, 21500);
});
