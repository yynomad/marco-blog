'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveCodeLanguage,
  extractPureCode,
  enhanceCodeBlocks
} = require('../themes/maupassant/source/js/copycode');

function createMockCodeDom(classStr, lines) {
  const children = [];
  const listeners = {};
  const attrs = { class: classStr };
  const classSet = new Set(classStr.split(/\s+/).filter(Boolean));

  const lineNodes = lines.map(text => ({ textContent: text }));
  const codePre = {
    querySelectorAll(sel) {
      return sel === '.line' ? lineNodes : [];
    },
    textContent: lines.join('')
  };

  let injectedHeader = null;

  const figure = {
    className: classStr,
    firstChild: { tagName: 'TABLE' },
    classList: {
      add(cls) {
        classSet.add(cls);
        figure.className = Array.from(classSet).join(' ');
      },
      contains(cls) {
        return classSet.has(cls);
      }
    },
    getAttribute(name) {
      return name === 'class' ? figure.className : attrs[name];
    },
    querySelector(sel) {
      if (sel === '.code-header') return injectedHeader;
      if (sel === 'td.code pre') return codePre;
      return null;
    },
    insertBefore(node) {
      injectedHeader = node;
      children.unshift(node);
    },
    appendChild(node) {
      injectedHeader = node;
      children.push(node);
    }
  };

  const doc = {
    querySelectorAll(sel) {
      return sel === 'figure.highlight' ? [figure] : [];
    },
    createElement(tag) {
      const elAttrs = {};
      const elChildren = [];
      return {
        tagName: tag.toUpperCase(),
        className: '',
        type: '',
        textContent: '',
        children: elChildren,
        setAttribute(k, v) {
          elAttrs[k] = String(v);
        },
        getAttribute(k) {
          return elAttrs[k];
        },
        appendChild(c) {
          elChildren.push(c);
        },
        addEventListener(evt, fn) {
          listeners[evt] = fn;
        }
      };
    }
  };

  return { doc, figure, getHeader: () => injectedHeader, listeners };
}

test('resolveCodeLanguage normalizes Hexo highlight classes and aliases cleanly', () => {
  assert.equal(resolveCodeLanguage('highlight bash'), 'bash');
  assert.equal(resolveCodeLanguage('highlight plaintext'), 'text');
  assert.equal(resolveCodeLanguage('highlight sh'), 'bash');
  assert.equal(resolveCodeLanguage('highlight yml'), 'yaml');
  assert.equal(resolveCodeLanguage('highlight'), 'code');
});

test('extractPureCode preserves multi-line breaks across .line spans while ignoring gutter numbers', () => {
  const { figure } = createMockCodeDom('highlight python', [
    'def hello():',
    '    return 42'
  ]);
  assert.equal(extractPureCode(figure), 'def hello():\n    return 42');
});

test('enhanceCodeBlocks idempotently injects language header and copies pure code with status reset', async () => {
  const { doc, figure, getHeader, listeners } = createMockCodeDom(
    'highlight ts',
    ['const x = 1;', 'console.log(x);']
  );

  let copiedValue = null;
  let scheduledReset = null;
  const mockWin = {
    navigator: {
      clipboard: {
        writeText(val) {
          copiedValue = val;
          return Promise.resolve();
        }
      }
    },
    setTimeout(fn) {
      scheduledReset = fn;
      return 1;
    },
    clearTimeout() {}
  };

  assert.equal(
    enhanceCodeBlocks(doc, {
      window: mockWin,
      copyLabel: '复制',
      copiedLabel: '已复制'
    }),
    1
  );
  // Idempotent second call does not duplicate header
  assert.equal(enhanceCodeBlocks(doc, { window: mockWin }), 0);

  const header = getHeader();
  assert.ok(header);
  assert.equal(header.children[0].textContent, 'typescript');
  const button = header.children[1];
  assert.equal(button.textContent, '复制');
  assert.equal(figure.classList.contains('has-code-header'), true);

  listeners.click();
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(copiedValue, 'const x = 1;\nconsole.log(x);');
  assert.equal(button.getAttribute('data-copied'), 'true');
  assert.equal(button.textContent, '已复制');

  assert.ok(scheduledReset);
  scheduledReset();
  assert.equal(button.getAttribute('data-copied'), 'false');
  assert.equal(button.textContent, '复制');
});
