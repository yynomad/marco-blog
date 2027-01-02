'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  stripHtmlToText,
  countPostWords,
  formatWordCount,
  estimateReadingMinutes,
  cleanPostExcerpt,
  computeArchiveStats
} = require('../tools/post-stats');

test('stripHtmlToText removes highlight gutter line numbers and separates headings from paragraphs', () => {
  const html = `
    <h2>一、核心架构</h2><p>这是第一段正文。</p>
    <figure class="highlight js"><table><tr>
      <td class="gutter"><pre><span class="line">1</span><span class="line">2</span></pre></td>
      <td class="code"><pre><span class="line">const x = 42;</span></pre></td>
    </tr></table></figure>
  `;
  const text = stripHtmlToText(html);
  assert.match(text, /一、核心架构 这是第一段正文。/);
  assert.match(text, /const x = 42/);
  assert.doesNotMatch(text, /1\s*2/);
});

test('countPostWords, formatWordCount, and estimateReadingMinutes handle CJK + English mixed posts', () => {
  const html = '<p>构建 AI Agent 系统需要 reliable 的 workflow orchestration。</p>';
  const count = countPostWords(html);
  // 7 Chinese chars ("构建系统需要的") + 5 English words ("AI", "Agent", "reliable", "workflow", "orchestration") = 12
  assert.equal(count, 12);
  assert.equal(estimateReadingMinutes(html), 1);
  assert.equal(estimateReadingMinutes('<p>' + '字'.repeat(1050) + '</p>', 350), 3);

  assert.equal(formatWordCount(850), '850');
  assert.equal(formatWordCount(3240), '3.2k');
  assert.equal(formatWordCount(18420), '1.8w');
});

test('cleanPostExcerpt truncates cleanly and computeArchiveStats aggregates years and words', () => {
  const excerpt = cleanPostExcerpt({
    content: '<h2>小标题</h2><p>' + '测试内容'.repeat(40) + '</p>'
  }, 30);
  assert.ok(excerpt.endsWith('…'));
  assert.ok(excerpt.startsWith('小标题 测试内容'));

  const stats = computeArchiveStats([
    { date: '2026-12-30T00:00:00Z', content: '<p>' + '字'.repeat(1200) + '</p>', published: true },
    { date: '2025-02-10T00:00:00Z', content: '<p>' + '字'.repeat(800) + '</p>', published: true },
    { date: '2026-06-01T00:00:00Z', content: '<p>草稿</p>', published: false }
  ]);
  assert.equal(stats.totalPosts, 2);
  assert.equal(stats.yearSpan, 2);
  assert.equal(stats.yearRange, '2025 – 2026');
  assert.equal(stats.totalWords, 2000);
  assert.equal(stats.totalWordsFormatted, '2k');
  assert.equal(stats.avgPerYear, 1);
});
