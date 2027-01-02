'use strict';

const {
  countPostWords,
  formatWordCount,
  estimateReadingMinutes,
  cleanPostExcerpt,
  computeArchiveStats
} = require('../tools/post-stats');

hexo.extend.helper.register('post_word_count', function(post) {
  return countPostWords(post);
});

hexo.extend.helper.register('post_word_count_label', function(post) {
  return formatWordCount(countPostWords(post));
});

hexo.extend.helper.register('post_reading_minutes', function(post) {
  return estimateReadingMinutes(post);
});

hexo.extend.helper.register('post_clean_excerpt', function(post, maxLen) {
  return cleanPostExcerpt(post, maxLen || 150);
});

hexo.extend.helper.register('site_archive_stats', function(site) {
  const posts = site && site.posts && typeof site.posts.toArray === 'function'
    ? site.posts.toArray()
    : [];
  return computeArchiveStats(posts);
});
