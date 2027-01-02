'use strict';

const {
  resolvePostCategory,
  buildSearchIndex,
  summarizeCategoryPills
} = require('../tools/search-index');

hexo.extend.generator.register('local-search-json', function(locals) {
  const posts =
    locals && locals.posts && typeof locals.posts.toArray === 'function'
      ? locals.posts.toArray()
      : [];
  const root = (this.config && this.config.root) || '/';
  return {
    path: 'search.json',
    data: JSON.stringify(buildSearchIndex(posts, { root }))
  };
});

hexo.extend.helper.register('post_resolved_category', function(post) {
  return resolvePostCategory(post);
});

hexo.extend.helper.register('site_category_pills', function(site) {
  const posts =
    site && site.posts && typeof site.posts.toArray === 'function'
      ? site.posts.toArray()
      : [];
  return summarizeCategoryPills(posts);
});

hexo.extend.helper.register('site_published_post_count', function(site) {
  const posts =
    site && site.posts && typeof site.posts.toArray === 'function'
      ? site.posts.toArray().filter(p => p && p.published !== false)
      : [];
  return posts.length;
});
