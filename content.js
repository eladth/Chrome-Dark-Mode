// Dark Mode Everywhere — content script.
// Inverts the page with a CSS filter on <html>, then re-inverts media so
// photos and videos keep their real colours. Runs in every frame.
(() => {
  // Skip if a live copy is already running in this frame. A copy left over from
  // before an extension reload is "orphaned" (its chrome APIs are dead) and gets replaced.
  if (typeof window.__darkModeEverywhereAlive === 'function' && window.__darkModeEverywhereAlive()) return;
  const extensionAlive = () => { try { return !!chrome.runtime.id; } catch (_) { return false; } };
  window.__darkModeEverywhereAlive = extensionAlive;
  document.querySelectorAll('style#dark-mode-everywhere').forEach((el) => el.remove());

  const DEFAULTS = {
    enabled: true,     // global on/off
    autoDetect: true,  // skip sites that are already dark
    brightness: 100,   // percent
    contrast: 95,      // percent
    sepia: 0,          // percent
    sites: {},         // hostname -> true/false explicit override
    detected: {},      // hostname -> true if the site was measured as already dark
  };

  const isTop = window === window.top;

  // Settings are keyed by the top-level site, so iframes follow the page they are in.
  const siteKey = (() => {
    if (isTop) return location.hostname;
    const ao = location.ancestorOrigins;
    if (ao && ao.length) {
      try { return new URL(ao[ao.length - 1]).hostname; } catch (_) {}
    }
    return location.hostname;
  })();

  let settings = { ...DEFAULTS };
  let selfDark = null; // this frame's own measurement; null = not measured yet

  const style = document.createElement('style');
  style.id = 'dark-mode-everywhere';

  // A constructed stylesheet applies to the document even before <html> exists,
  // so the very first paint is already dark. The <style> element is a backup in
  // case a site overwrites document.adoptedStyleSheets.
  let sheet = null;
  try { sheet = new CSSStyleSheet(); } catch (_) {}

  const MEDIA = [
    'img', 'video', 'picture', 'canvas', 'iframe', 'embed', 'object',
    'svg image', '[style*="background-image"]', '[style*="background: url"]',
    '[style*="background:url"]',
  ].join(',\n');

  function buildCss(s) {
    const filter =
      `invert(1) hue-rotate(180deg) brightness(${s.brightness / 100}) ` +
      `contrast(${s.contrast / 100}) sepia(${s.sepia / 100})`;
    return `
html {
  filter: ${filter} !important;
  background: #fff !important;
  color-scheme: light !important;
}
${MEDIA} {
  filter: invert(1) hue-rotate(180deg) !important;
}
/* avoid double re-inversion of nested media */
picture img, picture source,
[style*="background-image"] img, [style*="background-image"] video {
  filter: none !important;
}
/* fullscreen content sits in the top layer, outside the html filter */
:fullscreen, :fullscreen video, :fullscreen img, :fullscreen canvas, :fullscreen iframe,
video:fullscreen {
  filter: none !important;
}
`;
  }

  // ---- decision ----------------------------------------------------------

  function siteIsDark() {
    if (isTop && selfDark !== null) return selfDark;
    return !!settings.detected[siteKey];
  }

  function shouldApply() {
    const override = settings.sites[siteKey];
    if (override === false) return false;
    if (override !== true) {
      if (!settings.enabled) return false;
      if (settings.autoDetect && siteIsDark()) return false;
    }
    // An iframe whose own content is already dark doesn't need inverting.
    if (!isTop && settings.autoDetect && selfDark) return false;
    return true;
  }

  function adopt(on) {
    if (!sheet) return;
    try {
      const list = document.adoptedStyleSheets;
      const has = list.includes(sheet);
      if (on && !has) document.adoptedStyleSheets = [...list, sheet];
      if (!on && has) document.adoptedStyleSheets = list.filter((s) => s !== sheet);
    } catch (_) {}
  }

  function mount() {
    adopt(true);
    const root = document.documentElement;
    if (root && style.parentNode !== root) root.appendChild(style);
  }

  // Sites skipped because they are already dark often switch to dark only once
  // their own CSS/JS has loaded, so the browser first paints its default white.
  // On those sites we paint a dark page background and dark browser UI colours
  // from the first frame. :where() has zero specificity, so any background or
  // color-scheme the site sets itself still wins.
  const GUARD_CSS = ':where(html) { background-color: #181818; color-scheme: dark; }';

  function isGuarded() {
    if (shouldApply()) return false;
    if (settings.sites[siteKey] !== undefined) return false; // user chose explicitly
    if (!settings.enabled || !settings.autoDetect) return false;
    return isTop && siteIsDark();
  }

  // 'invert' = full dark mode, 'guard' = dark background only, 'off' = nothing.
  function mode() {
    if (shouldApply()) return 'invert';
    return isGuarded() ? 'guard' : 'off';
  }

  let lastCss = '';
  function render() {
    const m = mode();
    if (m !== 'off') {
      const css = m === 'invert' ? buildCss(settings) : GUARD_CSS;
      if (css !== lastCss) {
        lastCss = css;
        style.textContent = css;
        if (sheet) { try { sheet.replaceSync(css); } catch (_) {} }
      }
      mount();
    } else {
      style.remove();
      adopt(false);
    }
  }

  // Temporarily switch our styles off (used while measuring the page's own colours).
  function setDisabled(off) {
    if (style.sheet) style.sheet.disabled = off;
    if (sheet) sheet.disabled = off;
  }

  // ---- already-dark detection -------------------------------------------

  function parseColor(str) {
    const m = str && str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }

  const luminance = (c) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;

  function bgAt(el) {
    for (; el && el.nodeType === 1; el = el.parentElement) {
      const c = parseColor(getComputedStyle(el).backgroundColor);
      if (c && c.a >= 0.5) return c;
    }
    return null;
  }

  function measureDark() {
    if (!document.body) return null;
    setDisabled(true); // measure the page's own colours
    try {
      const w = innerWidth, h = innerHeight;
      const points = [[0.5, 0.5], [0.5, 0.15], [0.2, 0.6], [0.8, 0.6], [0.5, 0.9]];
      let dark = 0, light = 0;
      for (const [fx, fy] of points) {
        const el = document.elementFromPoint(w * fx, h * fy);
        const c = bgAt(el) || bgAt(document.body) || bgAt(document.documentElement);
        if (!c) continue;
        luminance(c) < 0.35 ? dark++ : light++;
      }
      if (dark + light === 0) {
        // Fully transparent page: dark only if it opts into a dark-only color scheme.
        return getComputedStyle(document.documentElement).colorScheme.trim() === 'dark';
      }
      return dark > light;
    } finally {
      setDisabled(false);
    }
  }

  function remeasure() {
    if (!settings.autoDetect) return;
    const result = measureDark();
    if (result === null || result === selfDark) return;
    selfDark = result;
    if (isTop && !!settings.detected[siteKey] !== result) {
      const detected = { ...settings.detected };
      if (result) detected[siteKey] = true; else delete detected[siteKey];
      settings.detected = detected;
      chrome.storage.local.set({ detected });
    }
    render();
  }

  // ---- wiring -----------------------------------------------------------

  // Apply optimistically right away to avoid a white flash, then correct.
  render();

  chrome.storage.local.get(DEFAULTS).then((stored) => {
    settings = { ...DEFAULTS, ...stored };
    render();
    if (document.readyState !== 'loading') remeasure();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [k, { newValue }] of Object.entries(changes)) {
      settings[k] = newValue === undefined ? DEFAULTS[k] : newValue;
    }
    if (changes.autoDetect && settings.autoDetect) remeasure();
    render();
  });

  document.addEventListener('DOMContentLoaded', () => { mount(); render(); remeasure(); });
  window.addEventListener('load', remeasure);

  // Attach the moment <html> appears (it may not exist yet at document_start),
  // and re-attach if a site rebuilds <html>'s children or resets adoptedStyleSheets.
  // MutationObserver callbacks run before the next paint, so there is no flash.
  let watchedRoot = null;
  const observer = new MutationObserver(() => {
    if (!extensionAlive()) { observer.disconnect(); style.remove(); adopt(false); return; }
    const root = document.documentElement;
    if (root && root !== watchedRoot) {
      watchedRoot = root;
      observer.observe(root, { childList: true });
    }
    if (mode() !== 'off' && (style.parentNode !== root || (sheet && !document.adoptedStyleSheets.includes(sheet)))) mount();
  });
  observer.observe(document, { childList: true });
  if (document.documentElement) {
    watchedRoot = document.documentElement;
    observer.observe(watchedRoot, { childList: true });
  }

  if (isTop) {
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg.type === 'status') {
        reply({
          host: siteKey,
          applied: shouldApply(),
          override: settings.sites[siteKey],
          dark: siteIsDark(),
        });
      } else if (msg.type === 'toggle') {
        const sites = { ...settings.sites, [siteKey]: !shouldApply() };
        chrome.storage.local.set({ sites });
        reply({ ok: true });
      }
    });
  }
})();
