'use strict';

const {
  stripHtmlToText,
  countPostWords,
  formatWordCount,
  estimateReadingMinutes,
  cleanPostExcerpt
} = require('./post-stats');

const CATEGORY_RULES = [
  [
    '海外金融与生活',
    /ibkr|美股|wise|信用卡|对账单|保号|xesim|开户|入金|地址证明|手机|简历|投递/i
  ],
  [
    'Cloudflare 与网络',
    /cloudflare|edgetunnel|梯子|节点|vpn|xray|翻墙|证书|encrypt|yt-dlp|youtube|oracle|aws|服务器|google cloud|赠金|rustdesk|tailscale|macbook|挑战页面/i
  ],
  [
    'AI Agent',
    /agent|langchain|langgraph|claude|codex|openclaw|mcp|cursor|flow|colab|动漫|ai 做项目|视频系统/i
  ],
  ['后端与架构', /rds|raft|缓存|sentinel|数据库|架构|量化|后端/i],
  ['独立开发与工具', /hexo|notion|figma|博客|工具|图片|开发/i]
];

function collectionToNames(collection) {
  if (!collection) return [];
  const raw =
    typeof collection.toArray === 'function'
      ? collection.toArray()
      : Array.isArray(collection)
        ? collection
        : [collection];
  const names = [];
  for (const item of raw) {
    if (!item) continue;
    const name =
      typeof item === 'string'
        ? item.trim()
        : typeof item.name === 'string'
          ? item.name.trim()
          : '';
    if (name && name.toLowerCase() !== 'uncategorized') {
      names.push(name);
    }
  }
  return names;
}

function guessCategoryFromText(text) {
  const probe = String(text || '');
  for (const [label, regex] of CATEGORY_RULES) {
    if (regex.test(probe)) return label;
  }
  return '技术笔记';
}

function resolvePostCategory(post) {
  if (!post) return '技术笔记';
  const explicit = collectionToNames(post.categories);
  if (explicit.length > 0) return explicit[0];
  const tags = collectionToNames(post.tags).join(' ');
  return guessCategoryFromText(`${post.title || ''} ${tags}`);
}

function extractPostTags(post) {
  return collectionToNames(post && post.tags);
}

function formatPostDate(dateValue) {
  if (!dateValue) return '';
  if (typeof dateValue.format === 'function') {
    return String(dateValue.format('YYYY-MM-DD'));
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function dateTimestamp(dateValue) {
  if (!dateValue) return 0;
  if (typeof dateValue.valueOf === 'function') {
    const val = Number(dateValue.valueOf());
    if (!Number.isNaN(val)) return val;
  }
  const parsed = Date.parse(String(dateValue));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizePostUrl(post, root = '/') {
  const prefix = String(root || '/').replace(/\/+$/, '');
  let rel = String((post && (post.url || post.path)) || '').trim();
  rel = rel.replace(/^\/+/, '').replace(/index\.html$/i, '');
  const full = `${prefix}/${rel}`.replace(/\/{2,}/g, '/');
  return full || '/';
}

function buildSearchIndex(posts, options = {}) {
  const list = Array.isArray(posts)
    ? posts.filter(post => post && post.published !== false)
    : [];

  const sorted = [...list].sort(
    (a, b) => dateTimestamp(b.date) - dateTimestamp(a.date)
  );

  const maxContentLen =
    options.maxContentLength > 0 ? options.maxContentLength : 2400;

  return sorted.map(post => {
    const plainBody = stripHtmlToText(post.content || '');
    return {
      title: String(post.title || '').trim(),
      url: normalizePostUrl(post, options.root || '/'),
      date: formatPostDate(post.date),
      category: resolvePostCategory(post),
      tags: extractPostTags(post),
      readingMinutes: estimateReadingMinutes(post),
      wordCountLabel: formatWordCount(countPostWords(post)),
      excerpt: cleanPostExcerpt(post, 150),
      content: plainBody.slice(0, maxContentLen)
    };
  });
}

function summarizeCategoryPills(posts) {
  const list = Array.isArray(posts)
    ? posts.filter(post => post && post.published !== false)
    : [];
  const counts = new Map();
  for (const post of list) {
    const cat = resolvePostCategory(post);
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

module.exports = {
  guessCategoryFromText,
  resolvePostCategory,
  extractPostTags,
  normalizePostUrl,
  buildSearchIndex,
  summarizeCategoryPills
};
