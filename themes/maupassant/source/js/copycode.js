'use strict';

(function(root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && root.document) {
    root.BlogCopyCode = api;
    api.initBrowser(root);
  }
})(typeof window !== 'undefined' ? window : null, function() {
  var IGNORED_CLASSES = {
    highlight: true,
    codeblock: true,
    'has-code-header': true
  };

  var LANG_ALIASES = {
    plain: 'text',
    plaintext: 'text',
    txt: 'text',
    sh: 'bash',
    zsh: 'bash',
    shell: 'bash',
    console: 'bash',
    js: 'javascript',
    ts: 'typescript',
    py: 'python',
    yml: 'yaml',
    md: 'markdown'
  };

  function resolveCodeLanguage(classInput) {
    var list = [];
    if (Array.isArray(classInput)) {
      list = classInput;
    } else if (typeof classInput === 'string') {
      list = classInput.trim().split(/\s+/);
    } else if (classInput && typeof classInput.length === 'number') {
      list = Array.prototype.slice.call(classInput);
    }

    for (var i = 0; i < list.length; i++) {
      var raw = String(list[i] || '').trim().toLowerCase();
      if (!raw || IGNORED_CLASSES[raw]) continue;
      if (raw.indexOf('language-') === 0) {
        raw = raw.slice('language-'.length);
      } else if (raw.indexOf('lang-') === 0) {
        raw = raw.slice('lang-'.length);
      }
      if (!raw || IGNORED_CLASSES[raw]) continue;
      return LANG_ALIASES[raw] || raw;
    }
    return 'code';
  }

  function extractPureCode(figureEl) {
    if (!figureEl || typeof figureEl.querySelector !== 'function') {
      return '';
    }
    var codePre =
      figureEl.querySelector('td.code pre') ||
      figureEl.querySelector('.code pre') ||
      figureEl.querySelector('pre');
    if (!codePre) return '';

    if (typeof codePre.querySelectorAll === 'function') {
      var lineNodes = codePre.querySelectorAll('.line');
      if (lineNodes && lineNodes.length > 0) {
        var lines = [];
        for (var i = 0; i < lineNodes.length; i++) {
          lines.push(lineNodes[i].textContent || '');
        }
        return lines.join('\n');
      }
    }

    var text =
      typeof codePre.innerText === 'string' && codePre.innerText.length > 0
        ? codePre.innerText
        : codePre.textContent || '';
    return text.replace(/\n$/, '');
  }

  function copyTextToClipboard(text, win) {
    var nav = win && win.navigator;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(text).then(
        function() {
          return true;
        },
        function() {
          return fallbackExecCopy(text, win && win.document);
        }
      );
    }
    return Promise.resolve(fallbackExecCopy(text, win && win.document));
  }

  function fallbackExecCopy(text, doc) {
    if (!doc || typeof doc.createElement !== 'function' || !doc.body) {
      return false;
    }
    try {
      var textarea = doc.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      doc.body.appendChild(textarea);
      if (typeof textarea.select === 'function') textarea.select();
      var ok =
        typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
      doc.body.removeChild(textarea);
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }

  function enhanceCodeBlocks(doc, options) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
    var opts = options || {};
    var copyLabel = opts.copyLabel || '复制';
    var copiedLabel = opts.copiedLabel || '已复制';
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var timerFn =
      (win && typeof win.setTimeout === 'function' && win.setTimeout.bind(win)) ||
      setTimeout;
    var clearTimerFn =
      (win &&
        typeof win.clearTimeout === 'function' &&
        win.clearTimeout.bind(win)) ||
      clearTimeout;

    var figures = doc.querySelectorAll('figure.highlight');
    var enhanced = 0;

    for (var i = 0; i < figures.length; i++) {
      (function(figure) {
        if (
          figure.querySelector &&
          figure.querySelector('.code-header')
        ) {
          return;
        }

        var classAttr =
          (typeof figure.getAttribute === 'function' &&
            figure.getAttribute('class')) ||
          figure.className ||
          '';
        var lang = resolveCodeLanguage(classAttr);
        var figcaption =
          typeof figure.querySelector === 'function'
            ? figure.querySelector('figcaption')
            : null;
        var captionText = figcaption
          ? String(figcaption.textContent || '').trim()
          : '';
        if (
          captionText &&
          captionText.toLowerCase() !== 'text' &&
          captionText.toLowerCase() !== lang
        ) {
          lang = lang + ' · ' + captionText;
        }
        if (figcaption && figcaption.style) {
          figcaption.style.display = 'none';
        }

        var header = doc.createElement('div');
        header.className = 'code-header';

        var langSpan = doc.createElement('span');
        langSpan.className = 'code-header__lang';
        langSpan.textContent = lang;

        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'code-copy-btn';
        btn.setAttribute('aria-label', '复制代码');
        btn.setAttribute('data-copy-label', copyLabel);
        btn.setAttribute('data-copied-label', copiedLabel);
        btn.textContent = copyLabel;

        var resetTimer = null;
        btn.addEventListener('click', function() {
          var code = extractPureCode(figure);
          copyTextToClipboard(code, win).then(function() {
            btn.setAttribute('data-copied', 'true');
            btn.textContent = copiedLabel;
            if (resetTimer) clearTimerFn(resetTimer);
            resetTimer = timerFn(function() {
              btn.setAttribute('data-copied', 'false');
              btn.textContent = copyLabel;
              resetTimer = null;
            }, opts.resetDelayMs || 2000);
          });
        });

        header.appendChild(langSpan);
        header.appendChild(btn);

        if (figure.classList && typeof figure.classList.add === 'function') {
          figure.classList.add('has-code-header');
        } else {
          figure.className = (figure.className + ' has-code-header').trim();
        }

        if (figure.firstChild) {
          figure.insertBefore(header, figure.firstChild);
        } else {
          figure.appendChild(header);
        }
        enhanced++;
      })(figures[i]);
    }

    return enhanced;
  }

  function initBrowser(win) {
    if (!win || !win.document) return;
    var doc = win.document;
    var scriptEl = doc.querySelector('script[src*="copycode.js"]');
    var attrText =
      scriptEl && typeof scriptEl.getAttribute === 'function'
        ? scriptEl.getAttribute('successtext')
        : '';
    var copiedLabel =
      attrText && attrText.length <= 8 ? attrText : '已复制';

    var run = function() {
      enhanceCodeBlocks(doc, {
        window: win,
        copyLabel: '复制',
        copiedLabel: copiedLabel
      });
    };

    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', run);
    } else {
      run();
    }
  }

  return {
    resolveCodeLanguage: resolveCodeLanguage,
    extractPureCode: extractPureCode,
    copyTextToClipboard: copyTextToClipboard,
    enhanceCodeBlocks: enhanceCodeBlocks,
    initBrowser: initBrowser
  };
});
