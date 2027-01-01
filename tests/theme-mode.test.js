'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STORAGE_KEY,
  LEGACY_KEY,
  GISCUS_ORIGIN,
  readStoredPreference,
  writeStoredPreference,
  resolveTheme,
  resolveGiscusTheme,
  createThemeController
} = require('../themes/maupassant/source/js/theme-mode');

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

function createMockMediaQuery(initialDark = false) {
  const listeners = new Set();
  return {
    matches: initialDark,
    addEventListener(type, fn) {
      if (type === 'change') listeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === 'change') listeners.delete(fn);
    },
    setDark(nextDark) {
      this.matches = nextDark;
      for (const fn of listeners) {
        fn({ matches: nextDark });
      }
    }
  };
}

function createMockDom() {
  const options = ['light', 'dark', 'system'];
  const buttons = options.map(option => {
    const attrs = new Map([
      ['data-theme-option', option],
      ['aria-pressed', 'false']
    ]);
    const classes = new Set();
    const clickHandlers = new Set();
    return {
      dataset: { themeOption: option },
      getAttribute(name) {
        return attrs.get(name) ?? null;
      },
      setAttribute(name, val) {
        attrs.set(name, String(val));
      },
      classList: {
        toggle(cls, force) {
          if (force) classes.add(cls);
          else classes.delete(cls);
        },
        contains(cls) {
          return classes.has(cls);
        }
      },
      addEventListener(type, fn) {
        if (type === 'click') clickHandlers.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'click') clickHandlers.delete(fn);
      },
      click() {
        for (const fn of clickHandlers) {
          fn({ currentTarget: this });
        }
      }
    };
  });

  const windowListeners = new Map();
  const win = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.get(type)?.delete(fn);
    },
    dispatchStorage(key) {
      for (const fn of windowListeners.get('storage') || []) {
        fn({ key });
      }
    },
    dispatchMessage(origin, data) {
      for (const fn of windowListeners.get('message') || []) {
        fn({ origin, data });
      }
    }
  };

  let giscusIframe = null;
  let giscusContainer = null;

  const doc = {
    documentElement: { dataset: {}, style: {} },
    getElementById(id) {
      return id === 'giscus-comments' ? giscusContainer : null;
    },
    querySelector(selector) {
      if (selector === 'iframe.giscus-frame') return giscusIframe;
      if (selector === '#giscus-comments') return giscusContainer;
      return null;
    },
    querySelectorAll(selector) {
      return selector === '[data-theme-option]' ? buttons : [];
    }
  };

  return {
    win,
    doc,
    buttons,
    setGiscus({ configuredTheme = 'preferred_color_scheme', iframe = null } = {}) {
      giscusContainer = {
        getAttribute(name) {
          return name === 'data-giscus-configured-theme' ? configuredTheme : null;
        }
      };
      giscusIframe = iframe;
    }
  };
}

test('defaults to system preference and tracks live OS prefers-color-scheme changes', () => {
  const storage = createMockStorage();
  const mediaQuery = createMockMediaQuery(true);
  const { win, doc, buttons } = createMockDom();
  const changes = [];

  const controller = createThemeController({
    window: win,
    document: doc,
    storage,
    mediaQuery,
    onThemeChange(state) {
      changes.push(state);
    }
  });

  assert.equal(controller.getPreference(), 'system');
  assert.equal(controller.getResolvedTheme(), 'dark');
  assert.equal(doc.documentElement.dataset.themePreference, 'system');
  assert.equal(doc.documentElement.dataset.theme, 'dark');
  assert.equal(doc.documentElement.dataset.dark, 'true');
  assert.equal(doc.documentElement.style.colorScheme, 'dark');
  assert.equal(buttons[2].getAttribute('aria-pressed'), 'true');
  assert.equal(buttons[2].classList.contains('is-active'), true);

  mediaQuery.setDark(false);
  assert.equal(controller.getResolvedTheme(), 'light');
  assert.equal(doc.documentElement.dataset.theme, 'light');
  assert.equal(doc.documentElement.dataset.dark, 'false');
  assert.equal(doc.documentElement.style.colorScheme, 'light');
  assert.equal(changes.at(-1).resolvedTheme, 'light');

  controller.destroy();
});

test('clicking light or dark locks theme against OS changes until system is chosen again', () => {
  const storage = createMockStorage();
  const mediaQuery = createMockMediaQuery(false);
  const { win, doc, buttons } = createMockDom();

  const controller = createThemeController({
    window: win,
    document: doc,
    storage,
    mediaQuery
  });

  // Click Dark button
  buttons[1].click();
  assert.equal(controller.getPreference(), 'dark');
  assert.equal(controller.getResolvedTheme(), 'dark');
  assert.equal(storage.getItem(STORAGE_KEY), 'dark');
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
  assert.equal(buttons[2].getAttribute('aria-pressed'), 'false');

  // OS switches to light/dark -> locked preference must stay dark
  mediaQuery.setDark(true);
  mediaQuery.setDark(false);
  assert.equal(controller.getResolvedTheme(), 'dark');
  assert.equal(doc.documentElement.dataset.theme, 'dark');

  // Click Light button
  buttons[0].click();
  assert.equal(controller.getPreference(), 'light');
  assert.equal(controller.getResolvedTheme(), 'light');
  assert.equal(storage.getItem(STORAGE_KEY), 'light');
  mediaQuery.setDark(true);
  assert.equal(controller.getResolvedTheme(), 'light');

  // Click System button -> immediately adopts current OS dark scheme
  buttons[2].click();
  assert.equal(controller.getPreference(), 'system');
  assert.equal(controller.getResolvedTheme(), 'dark');
  assert.equal(storage.getItem(STORAGE_KEY), 'system');

  controller.destroy();
});

test('migrates legacy localStorage.dark values and clears legacy key on next write', () => {
  const legacyDarkStorage = createMockStorage({ [LEGACY_KEY]: 'true' });
  assert.equal(readStoredPreference(legacyDarkStorage), 'dark');

  const legacyLightStorage = createMockStorage({ [LEGACY_KEY]: 'false' });
  assert.equal(readStoredPreference(legacyLightStorage), 'light');

  writeStoredPreference(legacyDarkStorage, 'system');
  assert.deepEqual(legacyDarkStorage.dump(), { [STORAGE_KEY]: 'system' });
});

test('falls back safely to system when storage has invalid values or throws SecurityError', () => {
  const corrupted = createMockStorage({ [STORAGE_KEY]: 'solarized', [LEGACY_KEY]: 'maybe' });
  assert.equal(readStoredPreference(corrupted), 'system');
  assert.equal(resolveTheme('invalid-mode', true), 'dark');

  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError: storage disabled');
    },
    setItem() {
      throw new Error('SecurityError: storage disabled');
    }
  };
  const mediaQuery = createMockMediaQuery(true);
  const { win, doc, buttons } = createMockDom();
  const controller = createThemeController({
    window: win,
    document: doc,
    storage: throwingStorage,
    mediaQuery
  });

  assert.equal(controller.getPreference(), 'system');
  assert.equal(controller.getResolvedTheme(), 'dark');
  buttons[0].click();
  assert.equal(controller.getPreference(), 'light');
  assert.equal(controller.getResolvedTheme(), 'light');

  controller.destroy();
});

test('synchronizes across browser tabs on storage events', () => {
  const storage = createMockStorage({ [STORAGE_KEY]: 'light' });
  const mediaQuery = createMockMediaQuery(false);
  const { win, doc, buttons } = createMockDom();

  const controller = createThemeController({
    window: win,
    document: doc,
    storage,
    mediaQuery
  });

  assert.equal(controller.getResolvedTheme(), 'light');
  storage.setItem(STORAGE_KEY, 'dark');
  win.dispatchStorage(STORAGE_KEY);

  assert.equal(controller.getPreference(), 'dark');
  assert.equal(controller.getResolvedTheme(), 'dark');
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');

  controller.destroy();
});

test('syncs Giscus iframe on theme switches and lazy-load ready message without redundant postMessage loops', () => {
  assert.equal(resolveGiscusTheme('dark', 'preferred_color_scheme'), 'dark_dimmed');
  assert.equal(resolveGiscusTheme('light', 'preferred_color_scheme'), 'light');
  assert.equal(resolveGiscusTheme('dark', 'noborder_gray'), 'noborder_gray');

  const storage = createMockStorage();
  const mediaQuery = createMockMediaQuery(false);
  const { win, doc, buttons, setGiscus } = createMockDom();
  const posted = [];
  const mockIframe = {
    contentWindow: {
      postMessage(payload, targetOrigin) {
        posted.push({ payload, targetOrigin });
      }
    }
  };

  // Start before lazy Giscus iframe exists in DOM
  setGiscus({ configuredTheme: 'preferred_color_scheme', iframe: null });
  const controller = createThemeController({
    window: win,
    document: doc,
    storage,
    mediaQuery
  });

  // User switches to Dark before scrolling down to lazy comments
  buttons[1].click();
  assert.equal(posted.length, 0);

  // User scrolls down -> Giscus iframe mounts and emits ready/resize message
  setGiscus({ configuredTheme: 'preferred_color_scheme', iframe: mockIframe });
  win.dispatchMessage('https://evil.example', { giscus: { resizeHeight: 200 } });
  assert.equal(posted.length, 0);

  win.dispatchMessage(GISCUS_ORIGIN, { giscus: { resizeHeight: 200 } });
  assert.equal(posted.length, 1);
  assert.deepEqual(posted[0], {
    payload: { giscus: { setConfig: { theme: 'dark_dimmed' } } },
    targetOrigin: GISCUS_ORIGIN
  });

  // Subsequent resizeHeight messages with unchanged theme must NOT re-post in a loop
  win.dispatchMessage(GISCUS_ORIGIN, { giscus: { resizeHeight: 240 } });
  assert.equal(posted.length, 1);

  // User switches to Light -> immediate postMessage to mounted iframe
  buttons[0].click();
  assert.equal(posted.length, 2);
  assert.deepEqual(posted[1], {
    payload: { giscus: { setConfig: { theme: 'light' } } },
    targetOrigin: GISCUS_ORIGIN
  });

  controller.destroy();
});
