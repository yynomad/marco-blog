'use strict';

(function(root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && root.document) {
    root.BlogLocalSearch = api;
    api.initBrowser(root);
  }
})(typeof window !== 'undefined' ? window : null, function() {
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(ch) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch];
    });
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function tokenizeQuery(rawQuery) {
    return String(rawQuery || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  }

  function highlightTextHtml(text, tokens) {
    var source = String(text || '');
    var cleanTokens = Array.isArray(tokens)
      ? tokens.filter(function(t) {
          return t && t.length > 0;
        })
      : [];
    if (!source || cleanTokens.length === 0) {
      return escapeHtml(source);
    }

    var sorted = cleanTokens
      .slice()
      .sort(function(a, b) {
        return b.length - a.length;
      })
      .map(escapeRegExp);
    var pattern = new RegExp('(' + sorted.join('|') + ')', 'gi');
    var parts = source.split(pattern);
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      if (i % 2 === 1) {
        out += '<mark class="search-hit">' + escapeHtml(part) + '</mark>';
      } else {
        out += escapeHtml(part);
      }
    }
    return out;
  }

  function buildSnippet(entry, tokens, maxLen) {
    var limit = maxLen > 0 ? maxLen : 110;
    var body = String((entry && (entry.content || entry.excerpt)) || '');
    var excerpt = String((entry && entry.excerpt) || '');
    if (!tokens || tokens.length === 0) {
      return excerpt.slice(0, limit);
    }
    var lower = body.toLowerCase();
    var firstIdx = -1;
    for (var i = 0; i < tokens.length; i++) {
      var idx = lower.indexOf(tokens[i]);
      if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
        firstIdx = idx;
      }
    }
    if (firstIdx === -1) {
      return (excerpt || body).slice(0, limit);
    }
    var start = Math.max(0, firstIdx - 28);
    var slice = body.slice(start, start + limit).trim();
    return (start > 0 ? '…' : '') + slice + (start + limit < body.length ? '…' : '');
  }

  function searchEntries(entries, rawQuery, limit) {
    var tokens = tokenizeQuery(rawQuery);
    if (!Array.isArray(entries) || tokens.length === 0) return [];
    var maxItems = limit > 0 ? limit : 10;

    var scored = [];
    for (var i = 0; i < entries.length; i++) {
      var item = entries[i];
      if (!item) continue;
      var titleLower = String(item.title || '').toLowerCase();
      var catLower = String(item.category || '').toLowerCase();
      var tagsLower = Array.isArray(item.tags)
        ? item.tags.join(' ').toLowerCase()
        : '';
      var excerptLower = String(item.excerpt || '').toLowerCase();
      var bodyLower = String(item.content || '').toLowerCase();

      var allMatched = true;
      var score = 0;
      for (var t = 0; t < tokens.length; t++) {
        var tok = tokens[t];
        var matchedToken = false;
        if (titleLower.indexOf(tok) !== -1) {
          score += 8;
          matchedToken = true;
        }
        if (catLower.indexOf(tok) !== -1 || tagsLower.indexOf(tok) !== -1) {
          score += 5;
          matchedToken = true;
        }
        if (excerptLower.indexOf(tok) !== -1) {
          score += 3;
          matchedToken = true;
        }
        if (bodyLower.indexOf(tok) !== -1) {
          score += 1;
          matchedToken = true;
        }
        if (!matchedToken) {
          allMatched = false;
          break;
        }
      }

      if (allMatched) {
        scored.push({
          entry: item,
          score: score,
          snippet: buildSnippet(item, tokens, 108),
          tokens: tokens
        });
      }
    }

    scored.sort(function(a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.entry.date || '').localeCompare(String(a.entry.date || ''));
    });

    return scored.slice(0, maxItems);
  }

  function filterEntriesByCategory(entries, category) {
    if (!Array.isArray(entries)) return [];
    var target = String(category || '').trim();
    if (!target || target === 'all') return entries.slice();
    return entries.filter(function(item) {
      return item && item.category === target;
    });
  }

  function renderPostCardHtml(entry, options) {
    var opts = options || {};
    var viewsEnabled = opts.viewsEnabled !== false;
    var hitsLabel = opts.hitsLabel || '阅读';
    var url = escapeHtml(entry.url || '/');
    var title = escapeHtml(entry.title || '');
    var excerpt = escapeHtml(entry.excerpt || '');
    var date = escapeHtml(entry.date || '');
    var category = escapeHtml(entry.category || '');
    var mins = Number(entry.readingMinutes) || 1;

    var tagsHtml = '';
    if (Array.isArray(entry.tags) && entry.tags.length > 0) {
      tagsHtml =
        '<div class="post-card__tags">' +
        entry.tags
          .map(function(tag) {
            return '<span class="tag-pill">' + escapeHtml(tag) + '</span>';
          })
          .join('') +
        '</div>';
    }

    var viewsHtml = viewsEnabled
      ? '<span class="post-views" data-view-path="' +
        url +
        '" data-view-mode="read" style="display:none;"><span class="meta-dot">·</span><span class="post-views-count"></span><span> ' +
        escapeHtml(hitsLabel) +
        '</span></span>'
      : '';

    return (
      '<article class="post-card post">' +
      '<h2 class="post-card__title post-title"><a class="post-card__link" href="' +
      url +
      '">' +
      title +
      '</a></h2>' +
      (excerpt ? '<p class="post-card__excerpt">' + excerpt + '</p>' : '') +
      '<div class="post-card__footer">' +
      '<div class="post-card__meta">' +
      (category
        ? '<span class="post-card__category">' + category + '</span><span class="meta-dot">·</span>'
        : '') +
      '<time datetime="' +
      date +
      '">' +
      date +
      '</time>' +
      '<span class="meta-dot">·</span>' +
      '<span>' +
      mins +
      ' 分钟阅读</span>' +
      viewsHtml +
      '</div>' +
      tagsHtml +
      '</div>' +
      '</article>'
    );
  }

  function initBrowser(win) {
    if (!win || !win.document) return;
    var doc = win.document;
    var cachedPromise = null;

    function loadIndex(searchUrl) {
      if (!cachedPromise) {
        cachedPromise = win
          .fetch(searchUrl || '/search.json')
          .then(function(res) {
            return res.ok ? res.json() : [];
          })
          .catch(function() {
            cachedPromise = null;
            return [];
          });
      }
      return cachedPromise;
    }

    function setup() {
      var container = doc.querySelector('.header-search');
      var searchUrl =
        (container && container.getAttribute('data-search-url')) ||
        '/search.json';
      var inputs = Array.prototype.slice.call(
        doc.querySelectorAll('[data-local-search-input]')
      );

      inputs.forEach(function(input) {
        var wrapper = input.closest('[data-search-box]') || input.parentElement;
        var dropdown =
          wrapper && wrapper.querySelector('[data-search-dropdown]');
        if (!dropdown) return;

        var activeIndex = -1;
        var currentResults = [];

        function closeDropdown() {
          dropdown.hidden = true;
          input.setAttribute('aria-expanded', 'false');
          activeIndex = -1;
        }

        function updateSelection() {
          var rows = dropdown.querySelectorAll('.search-dropdown__item');
          for (var i = 0; i < rows.length; i++) {
            rows[i].classList.toggle('is-selected', i === activeIndex);
          }
        }

        function renderResults(query, entries) {
          var trimmed = String(query || '').trim();
          if (!trimmed) {
            closeDropdown();
            return;
          }
          currentResults = searchEntries(entries, trimmed, 10);
          activeIndex = currentResults.length > 0 ? 0 : -1;

          if (currentResults.length === 0) {
            dropdown.innerHTML =
              '<div class="search-dropdown__empty">未找到包含 “' +
              escapeHtml(trimmed) +
              '” 的文章</div>';
          } else {
            dropdown.innerHTML =
              '<div class="search-dropdown__header">找到 ' +
              currentResults.length +
              ' 篇匹配文章</div>' +
              '<ul class="search-dropdown__list">' +
              currentResults
                .map(function(hit, idx) {
                  var e = hit.entry;
                  return (
                    '<li><a class="search-dropdown__item' +
                    (idx === 0 ? ' is-selected' : '') +
                    '" href="' +
                    escapeHtml(e.url) +
                    '">' +
                    '<div class="search-dropdown__top">' +
                    '<span class="search-dropdown__title">' +
                    highlightTextHtml(e.title, hit.tokens) +
                    '</span>' +
                    '<span class="search-dropdown__cat">' +
                    escapeHtml(e.category) +
                    '</span>' +
                    '</div>' +
                    (hit.snippet
                      ? '<p class="search-dropdown__snippet">' +
                        highlightTextHtml(hit.snippet, hit.tokens) +
                        '</p>'
                      : '') +
                    '<div class="search-dropdown__meta">' +
                    escapeHtml(e.date) +
                    ' · ' +
                    (Number(e.readingMinutes) || 1) +
                    ' 分钟阅读</div>' +
                    '</a></li>'
                  );
                })
                .join('') +
              '</ul>';
          }

          dropdown.hidden = false;
          input.setAttribute('aria-expanded', 'true');
        }

        input.addEventListener('focus', function() {
          loadIndex(searchUrl).then(function(entries) {
            if (input.value.trim()) renderResults(input.value, entries);
          });
        });

        input.addEventListener('input', function() {
          var q = input.value;
          if (!q.trim()) {
            closeDropdown();
            return;
          }
          loadIndex(searchUrl).then(function(entries) {
            if (input.value === q) renderResults(q, entries);
          });
        });

        input.addEventListener('keydown', function(event) {
          if (event.key === 'Escape') {
            closeDropdown();
            input.blur();
            return;
          }
          if (dropdown.hidden || currentResults.length === 0) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            activeIndex = (activeIndex + 1) % currentResults.length;
            updateSelection();
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            activeIndex =
              (activeIndex - 1 + currentResults.length) % currentResults.length;
            updateSelection();
          } else if (event.key === 'Enter' && activeIndex >= 0) {
            event.preventDefault();
            var target = currentResults[activeIndex];
            if (target && target.entry && target.entry.url) {
              win.location.href = target.entry.url;
            }
          }
        });

        doc.addEventListener('click', function(event) {
          if (wrapper && !wrapper.contains(event.target)) {
            closeDropdown();
          }
        });
      });

      // Global `/` or `Cmd/Ctrl + K` shortcut to focus visible search input
      doc.addEventListener('keydown', function(event) {
        var isCmdK =
          (event.metaKey || event.ctrlKey) &&
          String(event.key).toLowerCase() === 'k';
        var tag =
          (event.target && event.target.tagName
            ? event.target.tagName.toLowerCase()
            : '');
        var isTyping =
          tag === 'input' ||
          tag === 'textarea' ||
          Boolean(event.target && event.target.isContentEditable);

        if (isCmdK || (event.key === '/' && !isTyping && !event.metaKey && !event.ctrlKey)) {
          var visibleInput = inputs.find(function(el) {
            return el.offsetParent !== null;
          }) || inputs[0];
          if (visibleInput) {
            event.preventDefault();
            visibleInput.focus();
            if (typeof visibleInput.select === 'function') visibleInput.select();
          }
        }
      });

      // Homepage category pills filtering
      var categoryBar = doc.querySelector('[data-category-bar]');
      var feedEl = doc.querySelector('.post-feed');
      if (categoryBar && feedEl) {
        var initialFeedHtml = feedEl.innerHTML;
        var paginatorEl = doc.querySelector('[data-post-paginator]');
        var statusEl = doc.querySelector('[data-filter-status]');
        var statusTextEl = doc.querySelector('[data-filter-status-text]');
        var resetBtn = doc.querySelector('[data-filter-reset]');
        var pills = Array.prototype.slice.call(
          categoryBar.querySelectorAll('[data-category]')
        );
        var viewsEnabled =
          categoryBar.getAttribute('data-views-enabled') !== 'false';
        var hitsLabel = categoryBar.getAttribute('data-hits-label') || '阅读';

        function applyCategory(selectedCategory) {
          var targetCat = selectedCategory || 'all';
          pills.forEach(function(pill) {
            var active = pill.getAttribute('data-category') === targetCat;
            pill.classList.toggle('is-active', active);
            pill.setAttribute('aria-pressed', active ? 'true' : 'false');
          });

          if (targetCat === 'all') {
            feedEl.innerHTML = initialFeedHtml;
            if (paginatorEl) paginatorEl.hidden = false;
            if (statusEl) statusEl.hidden = true;
            if (win.BlogViews && typeof win.BlogViews.refresh === 'function') {
              win.BlogViews.refresh();
            }
            return;
          }

          loadIndex(searchUrl).then(function(entries) {
            var matched = filterEntriesByCategory(entries, targetCat);
            feedEl.innerHTML = matched
              .map(function(entry) {
                return renderPostCardHtml(entry, {
                  viewsEnabled: viewsEnabled,
                  hitsLabel: hitsLabel
                });
              })
              .join('');
            if (paginatorEl) paginatorEl.hidden = true;
            if (statusEl && statusTextEl) {
              statusTextEl.textContent =
                '「' + targetCat + '」专栏共 ' + matched.length + ' 篇文章';
              statusEl.hidden = false;
            }
            if (win.BlogViews && typeof win.BlogViews.refresh === 'function') {
              win.BlogViews.refresh();
            }
          });
        }

        pills.forEach(function(pill) {
          pill.addEventListener('click', function() {
            var clickedCat = pill.getAttribute('data-category') || 'all';
            var alreadyActive = pill.classList.contains('is-active');
            applyCategory(
              clickedCat !== 'all' && alreadyActive ? 'all' : clickedCat
            );
          });
        });

        if (resetBtn) {
          resetBtn.addEventListener('click', function() {
            applyCategory('all');
          });
        }
      }
    }

    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', setup);
    } else {
      setup();
    }
  }

  return {
    escapeHtml: escapeHtml,
    tokenizeQuery: tokenizeQuery,
    highlightTextHtml: highlightTextHtml,
    buildSnippet: buildSnippet,
    searchEntries: searchEntries,
    filterEntriesByCategory: filterEntriesByCategory,
    renderPostCardHtml: renderPostCardHtml,
    initBrowser: initBrowser
  };
});
