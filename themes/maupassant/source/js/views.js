(function () {
  function normalizePath(raw) {
    if (!raw) return '';
    var path = String(raw).split('#')[0].split('?')[0];
    try {
      path = decodeURIComponent(path);
    } catch (e) {}
    if (path.charAt(0) !== '/') path = '/' + path;
    path = path.replace(/\/{2,}/g, '/').replace(/\/index\.html$/i, '/');
    if (path.length > 1 && path.charAt(path.length - 1) === '/') {
      path = path.slice(0, -1);
    }
    return path;
  }

  function renderCount(el, count) {
    if (typeof count !== 'number' || !isFinite(count)) return;
    var target = el.querySelector('.post-views-count');
    if (!target) return;
    target.textContent = count.toLocaleString();
    el.style.display = '';
  }

  function initViews() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-view-path]'));
    if (nodes.length === 0) return;

    var hitNodes = [];
    var readNodes = [];

    nodes.forEach(function (el) {
      if (el.getAttribute('data-view-mode') === 'hit') {
        hitNodes.push(el);
      } else {
        readNodes.push(el);
      }
    });

    hitNodes.forEach(function (el) {
      var path = normalizePath(el.getAttribute('data-view-path'));
      if (!path) return;
      fetch('/api/views', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: path }),
      })
        .then(function (res) {
          return res.ok ? res.json() : null;
        })
        .then(function (data) {
          if (data && typeof data.views === 'number') {
            renderCount(el, data.views);
          }
        })
        .catch(function () {});
    });

    if (readNodes.length > 0) {
      var pathMap = {};
      var uniquePaths = [];
      readNodes.forEach(function (el) {
        var path = normalizePath(el.getAttribute('data-view-path'));
        if (!path) return;
        if (!pathMap[path]) {
          pathMap[path] = [];
          uniquePaths.push(path);
        }
        pathMap[path].push(el);
      });

      if (uniquePaths.length === 0) return;
      fetch('/api/views?paths=' + encodeURIComponent(uniquePaths.join(',')))
        .then(function (res) {
          return res.ok ? res.json() : null;
        })
        .then(function (data) {
          if (!data || !data.configured || !data.views) return;
          Object.keys(pathMap).forEach(function (path) {
            var count = data.views[path];
            if (typeof count === 'number') {
              pathMap[path].forEach(function (el) {
                renderCount(el, count);
              });
            }
          });
        })
        .catch(function () {});
    }
  }

  if (typeof window !== 'undefined') {
    window.BlogViews = { refresh: initViews };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initViews);
  } else {
    initViews();
  }
})();
