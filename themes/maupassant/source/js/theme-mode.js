'use strict';

(function(root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && root.document) {
    root.BlogThemeMode = api;
    api.initBrowser(root);
  }
})(typeof window !== 'undefined' ? window : null, function() {
  var STORAGE_KEY = 'theme-preference';
  var LEGACY_KEY = 'dark';
  var VALID_PREFERENCES = ['light', 'dark', 'system'];
  var GISCUS_ORIGIN = 'https://giscus.app';

  function normalizePreference(value) {
    return VALID_PREFERENCES.indexOf(value) !== -1 ? value : null;
  }

  function readStoredPreference(storage) {
    if (!storage || typeof storage.getItem !== 'function') {
      return 'system';
    }
    try {
      var stored = normalizePreference(storage.getItem(STORAGE_KEY));
      if (stored) {
        return stored;
      }
      var legacy = storage.getItem(LEGACY_KEY);
      if (legacy === 'true') {
        return 'dark';
      }
      if (legacy === 'false') {
        return 'light';
      }
    } catch (e) {
      return 'system';
    }
    return 'system';
  }

  function writeStoredPreference(storage, preference) {
    var normalized = normalizePreference(preference);
    if (!normalized || !storage || typeof storage.setItem !== 'function') {
      return false;
    }
    try {
      storage.setItem(STORAGE_KEY, normalized);
      if (typeof storage.removeItem === 'function') {
        storage.removeItem(LEGACY_KEY);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function resolveTheme(preference, systemPrefersDark) {
    var normalized = normalizePreference(preference) || 'system';
    if (normalized === 'system') {
      return systemPrefersDark ? 'dark' : 'light';
    }
    return normalized;
  }

  function applyThemeToRoot(rootEl, preference, resolvedTheme) {
    if (!rootEl) {
      return;
    }
    var normalized = normalizePreference(preference) || 'system';
    var resolved = resolvedTheme === 'dark' ? 'dark' : 'light';
    if (!rootEl.dataset) {
      rootEl.dataset = {};
    }
    rootEl.dataset.themePreference = normalized;
    rootEl.dataset.theme = resolved;
    rootEl.dataset.dark = resolved === 'dark' ? 'true' : 'false';
    if (rootEl.style) {
      rootEl.style.colorScheme = resolved;
    }
  }

  function resolveGiscusTheme(resolvedTheme, configuredTheme) {
    if (configuredTheme && configuredTheme !== 'preferred_color_scheme') {
      return configuredTheme;
    }
    return resolvedTheme === 'dark' ? 'dark_dimmed' : 'light';
  }

  function getConfiguredGiscusTheme(doc) {
    if (!doc) {
      return 'preferred_color_scheme';
    }
    var container = typeof doc.getElementById === 'function'
      ? doc.getElementById('giscus-comments')
      : (typeof doc.querySelector === 'function' ? doc.querySelector('#giscus-comments') : null);
    if (!container || typeof container.getAttribute !== 'function') {
      return 'preferred_color_scheme';
    }
    return container.getAttribute('data-giscus-configured-theme') || 'preferred_color_scheme';
  }

  function syncGiscusTheme(doc, resolvedTheme) {
    if (!doc || typeof doc.querySelector !== 'function') {
      return false;
    }
    var configured = getConfiguredGiscusTheme(doc);
    var giscusTheme = resolveGiscusTheme(resolvedTheme, configured);
    var clientScript = doc.querySelector('script[data-giscus-client="true"]');
    if (clientScript && typeof clientScript.setAttribute === 'function') {
      clientScript.setAttribute('data-theme', giscusTheme);
    }
    var iframe = doc.querySelector('iframe.giscus-frame');
    if (iframe && iframe.contentWindow && typeof iframe.contentWindow.postMessage === 'function') {
      try {
        iframe.contentWindow.postMessage(
          { giscus: { setConfig: { theme: giscusTheme } } },
          GISCUS_ORIGIN
        );
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  function updateSwitcherButtons(doc, preference) {
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return;
    }
    var normalized = normalizePreference(preference) || 'system';
    var buttons = doc.querySelectorAll('[data-theme-option]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var option = btn.getAttribute
        ? btn.getAttribute('data-theme-option')
        : (btn.dataset && btn.dataset.themeOption);
      var active = option === normalized;
      if (btn.setAttribute) {
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
      }
      if (btn.classList && typeof btn.classList.toggle === 'function') {
        btn.classList.toggle('is-active', active);
      }
    }
  }

  function createThemeController(env) {
    var win = (env && env.window) || null;
    var doc = (env && env.document) || (win && win.document) || null;
    var storage = env && 'storage' in env ? env.storage : null;
    if (storage === undefined && win) {
      try {
        storage = win.localStorage;
      } catch (e) {
        storage = null;
      }
    }
    var onThemeChange = env && typeof env.onThemeChange === 'function' ? env.onThemeChange : null;

    var mediaQuery = null;
    if (env && env.mediaQuery) {
      mediaQuery = env.mediaQuery;
    } else if (win && typeof win.matchMedia === 'function') {
      try {
        mediaQuery = win.matchMedia('(prefers-color-scheme: dark)');
      } catch (e) {
        mediaQuery = null;
      }
    }

    var currentPreference = readStoredPreference(storage);
    var currentResolved = resolveTheme(currentPreference, !!(mediaQuery && mediaQuery.matches));
    var lastAckedGiscusTheme = null;
    var menuOpen = false;

    var dropdown = doc && typeof doc.querySelector === 'function'
      ? doc.querySelector('[data-theme-dropdown]')
      : null;
    var trigger = doc && typeof doc.querySelector === 'function'
      ? doc.querySelector('.theme-switcher__trigger')
      : null;
    var menu = doc && typeof doc.querySelector === 'function'
      ? doc.querySelector('.theme-switcher__menu')
      : null;

    function setMenuOpen(nextOpen) {
      menuOpen = !!nextOpen;
      if (trigger && typeof trigger.setAttribute === 'function') {
        trigger.setAttribute('aria-expanded', menuOpen ? 'true' : 'false');
      }
      if (menu) {
        menu.hidden = !menuOpen;
        if (menuOpen && typeof menu.removeAttribute === 'function') {
          menu.removeAttribute('hidden');
        } else if (!menuOpen && typeof menu.setAttribute === 'function') {
          menu.setAttribute('hidden', '');
        }
      }
      if (dropdown && dropdown.classList && typeof dropdown.classList.toggle === 'function') {
        dropdown.classList.toggle('is-open', menuOpen);
      }
    }

    function render(notify) {
      var systemDark = !!(mediaQuery && mediaQuery.matches);
      var nextResolved = resolveTheme(currentPreference, systemDark);
      var changed = nextResolved !== currentResolved;
      currentResolved = nextResolved;
      if (changed) {
        lastAckedGiscusTheme = null;
      }
      if (doc && doc.documentElement) {
        applyThemeToRoot(doc.documentElement, currentPreference, currentResolved);
      }
      updateSwitcherButtons(doc, currentPreference);
      syncGiscusTheme(doc, currentResolved);
      if ((notify || changed) && onThemeChange) {
        onThemeChange({
          preference: currentPreference,
          resolvedTheme: currentResolved
        });
      }
    }

    function setPreference(nextPreference) {
      var normalized = normalizePreference(nextPreference);
      if (!normalized) {
        return currentPreference;
      }
      currentPreference = normalized;
      writeStoredPreference(storage, normalized);
      render(true);
      return currentPreference;
    }

    function handleButtonClick(event) {
      var btn = event && event.currentTarget;
      if (!btn) {
        return;
      }
      var option = btn.getAttribute
        ? btn.getAttribute('data-theme-option')
        : (btn.dataset && btn.dataset.themeOption);
      if (option) {
        setPreference(option);
      }
      setMenuOpen(false);
    }

    function handleTriggerClick(event) {
      if (event && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
      setMenuOpen(!menuOpen);
    }

    function handleDocumentClick(event) {
      if (!menuOpen) {
        return;
      }
      var target = event && event.target;
      if (dropdown && target && typeof dropdown.contains === 'function' && dropdown.contains(target)) {
        return;
      }
      setMenuOpen(false);
    }

    function handleDocumentKeydown(event) {
      if (!menuOpen || !event) {
        return;
      }
      if (event.key === 'Escape' || event.key === 'Esc') {
        setMenuOpen(false);
        if (trigger && typeof trigger.focus === 'function') {
          trigger.focus();
        }
      }
    }

    function handleSystemChange() {
      if (currentPreference === 'system') {
        render(true);
      }
    }

    function handleStorageChange(event) {
      if (!event || event.key === STORAGE_KEY || event.key === LEGACY_KEY || event.key === null) {
        currentPreference = readStoredPreference(storage);
        render(true);
      }
    }

    function handleGiscusMessage(event) {
      if (!event || event.origin !== GISCUS_ORIGIN) {
        return;
      }
      var data = event.data;
      if (!data || typeof data !== 'object' || !data.giscus) {
        return;
      }
      var targetTheme = resolveGiscusTheme(currentResolved, getConfiguredGiscusTheme(doc));
      if (lastAckedGiscusTheme === targetTheme) {
        return;
      }
      if (syncGiscusTheme(doc, currentResolved)) {
        lastAckedGiscusTheme = targetTheme;
      }
    }

    var buttons = doc && typeof doc.querySelectorAll === 'function'
      ? doc.querySelectorAll('[data-theme-option]')
      : [];
    for (var i = 0; i < buttons.length; i++) {
      if (typeof buttons[i].addEventListener === 'function') {
        buttons[i].addEventListener('click', handleButtonClick);
      }
    }

    if (trigger && typeof trigger.addEventListener === 'function') {
      trigger.addEventListener('click', handleTriggerClick);
    }

    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('click', handleDocumentClick);
      doc.addEventListener('keydown', handleDocumentKeydown);
    }

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleSystemChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleSystemChange);
      }
    }

    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('storage', handleStorageChange);
      win.addEventListener('message', handleGiscusMessage);
    }

    render(true);

    return {
      getPreference: function() {
        return currentPreference;
      },
      getResolvedTheme: function() {
        return currentResolved;
      },
      setPreference: setPreference,
      isMenuOpen: function() {
        return menuOpen;
      },
      setMenuOpen: setMenuOpen,
      sync: function() {
        render(true);
      },
      destroy: function() {
        for (var j = 0; j < buttons.length; j++) {
          if (typeof buttons[j].removeEventListener === 'function') {
            buttons[j].removeEventListener('click', handleButtonClick);
          }
        }
        if (trigger && typeof trigger.removeEventListener === 'function') {
          trigger.removeEventListener('click', handleTriggerClick);
        }
        if (doc && typeof doc.removeEventListener === 'function') {
          doc.removeEventListener('click', handleDocumentClick);
          doc.removeEventListener('keydown', handleDocumentKeydown);
        }
        if (mediaQuery) {
          if (typeof mediaQuery.removeEventListener === 'function') {
            mediaQuery.removeEventListener('change', handleSystemChange);
          } else if (typeof mediaQuery.removeListener === 'function') {
            mediaQuery.removeListener(handleSystemChange);
          }
        }
        if (win && typeof win.removeEventListener === 'function') {
          win.removeEventListener('storage', handleStorageChange);
          win.removeEventListener('message', handleGiscusMessage);
        }
      }
    };
  }

  function initBrowser(win) {
    if (!win || !win.document) {
      return null;
    }
    var storage = null;
    try {
      storage = win.localStorage;
    } catch (e) {
      storage = null;
    }
    return createThemeController({
      window: win,
      document: win.document,
      storage: storage
    });
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    LEGACY_KEY: LEGACY_KEY,
    VALID_PREFERENCES: VALID_PREFERENCES,
    GISCUS_ORIGIN: GISCUS_ORIGIN,
    normalizePreference: normalizePreference,
    readStoredPreference: readStoredPreference,
    writeStoredPreference: writeStoredPreference,
    resolveTheme: resolveTheme,
    resolveGiscusTheme: resolveGiscusTheme,
    syncGiscusTheme: syncGiscusTheme,
    applyThemeToRoot: applyThemeToRoot,
    updateSwitcherButtons: updateSwitcherButtons,
    createThemeController: createThemeController,
    initBrowser: initBrowser
  };
});
