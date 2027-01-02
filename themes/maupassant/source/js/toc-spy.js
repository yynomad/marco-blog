'use strict';

(function(root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && root.document) {
    root.BlogTocSpy = api;
    api.initBrowser(root);
  }
})(typeof window !== 'undefined' ? window : null, function() {
  function decodeHashId(href) {
    if (!href || typeof href !== 'string') return '';
    var idx = href.indexOf('#');
    if (idx === -1) return '';
    var raw = href.slice(idx + 1);
    if (!raw) return '';
    try {
      return decodeURIComponent(raw);
    } catch (e) {
      return raw;
    }
  }

  function findActiveHeadingId(headings, scrollY, offsetPx) {
    if (!Array.isArray(headings) || headings.length === 0) return null;
    var threshold = (Number(scrollY) || 0) + (typeof offsetPx === 'number' ? offsetPx : 110);
    var activeId = headings[0].id;
    for (var i = 0; i < headings.length; i++) {
      if (headings[i].top <= threshold) {
        activeId = headings[i].id;
      } else {
        break;
      }
    }
    return activeId;
  }

  function initBrowser(win) {
    if (!win || !win.document) return;
    var doc = win.document;

    var setup = function() {
      var nav = doc.querySelector('.article-toc-rail__nav');
      if (!nav) return;

      var links = Array.prototype.slice.call(nav.querySelectorAll('a[href*="#"]'));
      if (links.length === 0) return;

      var items = [];
      for (var i = 0; i < links.length; i++) {
        var id = decodeHashId(links[i].getAttribute('href'));
        var targetEl = id ? doc.getElementById(id) : null;
        if (targetEl) {
          items.push({ id: id, link: links[i], target: targetEl });
        }
      }
      if (items.length === 0) return;

      function setActive(activeId) {
        for (var j = 0; j < items.length; j++) {
          var isMatch = items[j].id === activeId;
          if (items[j].link.classList) {
            items[j].link.classList.toggle('is-active', isMatch);
          }
          if (isMatch) {
            items[j].link.setAttribute('aria-current', 'location');
          } else {
            items[j].link.removeAttribute('aria-current');
          }
        }
      }

      function computeAndApply() {
        var scrollY =
          typeof win.scrollY === 'number'
            ? win.scrollY
            : doc.documentElement.scrollTop || 0;
        var positions = items
          .map(function(item) {
            var rect = item.target.getBoundingClientRect();
            return { id: item.id, top: rect.top + scrollY };
          })
          .sort(function(a, b) {
            return a.top - b.top;
          });

        var activeId = findActiveHeadingId(positions, scrollY, 110);
        if (activeId) setActive(activeId);
      }

      var ticking = false;
      function onScroll() {
        if (ticking) return;
        ticking = true;
        var raf =
          win.requestAnimationFrame ||
          function(cb) {
            return setTimeout(cb, 16);
          };
        raf(function() {
          ticking = false;
          computeAndApply();
        });
      }

      for (var k = 0; k < items.length; k++) {
        (function(item) {
          item.link.addEventListener('click', function() {
            setActive(item.id);
          });
        })(items[k]);
      }

      win.addEventListener('scroll', onScroll, { passive: true });
      win.addEventListener('resize', onScroll);
      computeAndApply();
    };

    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', setup);
    } else {
      setup();
    }
  }

  return {
    decodeHashId: decodeHashId,
    findActiveHeadingId: findActiveHeadingId,
    initBrowser: initBrowser
  };
});
