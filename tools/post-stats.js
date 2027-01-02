'use strict';

const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const WORD_REGEX = /[A-Za-z0-9]+(?:[-_'.][A-Za-z0-9]+)*/g;

const ENTITY_MAP = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&#x2F;': '/',
  '&#47;': '/'
};

function stripHtmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<td\b[^>]*class=["'][^"']*gutter[^"']*["'][^>]*>[\s\S]*?<\/td>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre|section|article|header|footer)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|#x27|#x2F|#47);/gi, match => {
      const lower = match.toLowerCase();
      for (const key of Object.keys(ENTITY_MAP)) {
        if (key.toLowerCase() === lower) return ENTITY_MAP[key];
      }
      return match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractHtml(htmlOrPost) {
  if (typeof htmlOrPost === 'string') return htmlOrPost;
  if (htmlOrPost && typeof htmlOrPost.content === 'string') return htmlOrPost.content;
  return '';
}

function countPostWords(htmlOrPost) {
  const text = stripHtmlToText(extractHtml(htmlOrPost));
  if (!text) return 0;
  const cjkMatches = text.match(CJK_REGEX);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const withoutCjk = text.replace(CJK_REGEX, ' ');
  const wordMatches = withoutCjk.match(WORD_REGEX);
  const wordCount = wordMatches ? wordMatches.length : 0;
  return cjkCount + wordCount;
}

function formatWordCount(count) {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 10000) {
    return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}w`;
  }
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(n));
}

function estimateReadingMinutes(htmlOrPost, wordsPerMinute = 350) {
  const words = countPostWords(htmlOrPost);
  const rate = wordsPerMinute > 0 ? wordsPerMinute : 350;
  return Math.max(1, Math.round(words / rate));
}

function cleanPostExcerpt(post, maxLength = 150) {
  if (!post) return '';
  const raw = post.description || post.excerpt || post.content || '';
  const text = stripHtmlToText(raw);
  if (!text) return '';
  const limit = maxLength > 0 ? maxLength : 150;
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trim()}…`;
}

function extractYear(dateValue) {
  if (!dateValue) return null;
  if (typeof dateValue.format === 'function') {
    return String(dateValue.format('YYYY'));
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return String(parsed.getUTCFullYear());
}

function computeArchiveStats(posts) {
  const list = Array.isArray(posts)
    ? posts.filter(post => post && post.published !== false)
    : [];
  let totalWords = 0;
  const yearSet = new Set();

  for (const post of list) {
    totalWords += countPostWords(post);
    const year = extractYear(post.date);
    if (year) yearSet.add(year);
  }

  const years = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
  const yearSpan = years.length;
  const yearRange = years.length > 1
    ? `${years[years.length - 1]} – ${years[0]}`
    : (years[0] || '-');

  return {
    totalPosts: list.length,
    yearSpan,
    yearRange,
    totalWords,
    totalWordsFormatted: formatWordCount(totalWords),
    avgPerYear: list.length === 0 ? 0 : Math.round(list.length / Math.max(1, yearSpan))
  };
}

module.exports = {
  stripHtmlToText,
  countPostWords,
  formatWordCount,
  estimateReadingMinutes,
  cleanPostExcerpt,
  computeArchiveStats
};
