'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolvePostCategory,
  buildSearchIndex,
  summarizeCategoryPills
} = require('../tools/search-index');
const {
  highlightTextHtml,
  searchEntries,
  filterEntriesByCategory,
  renderPostCardHtml
} = require('../themes/maupassant/source/js/local-search');

const SAMPLE_POSTS = [
  {
    title: '如何用 Agent 执行长任务',
    path: 'codex-long-running-tasks',
    date: '2026-10-14',
    notion_id: 'secret-notion-uuid-must-not-leak',
    notion_hash: 'secret-hash-must-not-leak',
    tags: [{ name: 'codex' }, { name: 'agent' }],
    categories: [],
    content:
      '<p>从 25 小时实验到可复用的 Skill，我如何让 AI 先写文档，再写代码。</p>'
  },
  {
    title: 'RDS 高可用为什么难',
    path: 'rds-ha-failover-design',
    date: '2026-06-20',
    tags: ['mysql'],
    categories: [],
    content: '<p>从 Sentinel、GTID 选主到 Failover 自恢复。</p>'
  },
  {
    title: '草稿文章不应被索引',
    path: 'draft-post',
    date: '2026-11-01',
    published: false,
    content: '<p>未发布草稿</p>'
  }
];

test('buildSearchIndex strips notion secrets, skips drafts, and resolves smart categories', () => {
  const index = buildSearchIndex(SAMPLE_POSTS);
  assert.equal(index.length, 2);
  assert.equal(index[0].title, '如何用 Agent 执行长任务');
  assert.equal(index[0].url, '/codex-long-running-tasks');
  assert.equal(index[0].category, 'AI Agent');
  assert.equal(index[1].category, '后端与架构');

  const serialized = JSON.stringify(index);
  assert.doesNotMatch(serialized, /notion_id|notion_hash|secret-notion-uuid/);

  const pills = summarizeCategoryPills(SAMPLE_POSTS);
  assert.equal(pills.length, 2);
  assert.deepEqual(
    Object.fromEntries(pills.map(p => [p.name, p.count])),
    { 'AI Agent': 1, '后端与架构': 1 }
  );
  assert.equal(
    resolvePostCategory({
      title: '任意标题',
      categories: [{ name: '自定义专栏' }]
    }),
    '自定义专栏'
  );
});

test('searchEntries ranks multi-token queries across title/body/tags and highlightTextHtml escapes HTML safely', () => {
  const index = buildSearchIndex(SAMPLE_POSTS);
  const hits = searchEntries(index, 'agent skill');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].entry.url, '/codex-long-running-tasks');

  const gtidHits = searchEntries(index, 'GTID');
  assert.equal(gtidHits.length, 1);
  assert.equal(gtidHits[0].entry.title, 'RDS 高可用为什么难');

  assert.equal(searchEntries(index, '不存在关键词').length, 0);

  const highlighted = highlightTextHtml('<script>Agent</script>', ['agent']);
  assert.equal(
    highlighted,
    '&lt;script&gt;<mark class="search-hit">Agent</mark>&lt;/script&gt;'
  );
});

test('filterEntriesByCategory filters columns and renderPostCardHtml keeps D1 data-view-path contract', () => {
  const index = buildSearchIndex(SAMPLE_POSTS);
  assert.equal(filterEntriesByCategory(index, 'all').length, 2);
  assert.equal(filterEntriesByCategory(index, '后端与架构').length, 1);

  const cardHtml = renderPostCardHtml(index[0], {
    viewsEnabled: true,
    hitsLabel: '阅读'
  });
  assert.match(cardHtml, /data-view-path="\/codex-long-running-tasks"/);
  assert.match(cardHtml, /class="post-card__category">AI Agent<\/span>/);
});
