'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

function ensureSiteBuilt() {
  const stylePath = path.join(publicDir, 'css', 'style.css');
  const indexPath = path.join(publicDir, 'index.html');
  const jsPath = path.join(publicDir, 'js', 'theme-mode.js');
  if (!fs.existsSync(stylePath) || !fs.existsSync(indexPath) || !fs.existsSync(jsPath)) {
    execFileSync('npx', ['hexo', 'generate'], { cwd: rootDir, stdio: 'pipe' });
  }
}

function findFirstPostHtml(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!/^\d{4}$/.test(entry.name) || !entry.isDirectory()) continue;
    const stack = [path.join(dir, entry.name)];
    while (stack.length > 0) {
      const current = stack.pop();
      for (const child of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, child.name);
        if (child.isDirectory()) stack.push(full);
        else if (child.isFile() && child.name === 'index.html') return full;
      }
    }
  }
  return null;
}

test('generated CSS uses native CSS custom properties for light/dark palette without filter invert hack', () => {
  ensureSiteBuilt();
  const css = fs.readFileSync(path.join(publicDir, 'css', 'style.css'), 'utf8');

  assert.match(css, /:root\s*\{[\s\S]*?--bg-page:\s*#ffffff/i);
  assert.match(css, /html\[data-theme=['"]?dark['"]?\]\s*\{[\s\S]*?--bg-page:\s*#14161a/i);
  assert.match(css, /\.theme-switcher\b/);
  assert.match(css, /\.theme-switcher__btn\b/);
  assert.doesNotMatch(css, /invert\(100%\)/i);
  assert.doesNotMatch(css, /\.darkmode-toggle\b/);
  assert.doesNotMatch(css, /text-justify:\s*distribute/i);
  assert.match(css, /\.post\s+\.post-content\s*\{[^}]*text-align:\s*left/i);
  assert.doesNotMatch(css, /\.post\s+\.post-content\s*\{[^}]*text-align:\s*justify/i);
  assert.doesNotMatch(css, /Times New Roman|Cambria|Georgia|TIBch/i);
  assert.match(css, /#header[\s\S]*?position:\s*sticky/i);
  assert.match(css, /backdrop-filter:\s*saturate\(180%\)\s*blur\(12px\)/i);
});

test('generated homepage and post pages embed head FOUC guard, three-state header capsule, and theme-mode script', () => {
  ensureSiteBuilt();
  const indexHtml = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const postFile = findFirstPostHtml(publicDir);
  assert.ok(postFile, 'expected at least one generated post HTML file');
  const postHtml = fs.readFileSync(postFile, 'utf8');

  for (const html of [indexHtml, postHtml]) {
    const headEnd = html.indexOf('</head>');
    assert.ok(headEnd > 0, 'expected </head> in generated page');
    const headHtml = html.slice(0, headEnd);
    const bodyHtml = html.slice(headEnd);

    // FOUC guard runs in <head> before stylesheets paint
    assert.match(headHtml, /id=["']theme-init["']/);
    assert.match(headHtml, /theme-preference/);
    assert.ok(headHtml.indexOf('theme-init') < headHtml.indexOf('/css/style.css'));

    // Visible switcher is inside body #header, not inside <head>
    assert.doesNotMatch(headHtml, /theme-switcher/);
    assert.match(bodyHtml, /class=["'][^"']*theme-switcher[^"']*["']/);
    assert.match(bodyHtml, /class=["'][^"']*theme-switcher__trigger[^"']*["']/);
    assert.match(bodyHtml, /class=["'][^"']*theme-switcher__menu[^"']*["']/);
    assert.match(bodyHtml, /data-theme-option=["']light["']/);
    assert.match(bodyHtml, /data-theme-option=["']dark["']/);
    assert.match(bodyHtml, /data-theme-option=["']system["']/);
    assert.match(bodyHtml, /\/js\/theme-mode\.js/);
  }

  // Post page dynamically initializes Giscus client with active resolved blog theme
  assert.match(postHtml, /id=["']giscus-comments["']/);
  assert.match(postHtml, /data-giscus-configured-theme=["']preferred_color_scheme["']/);
  assert.match(postHtml, /https:\/\/giscus\.app\/client\.js/);
  assert.match(postHtml, /dark_dimmed/);

  // Homepage renders profile hero and modern post cards without legacy readmore boxes or duplicate sidebar
  assert.match(indexHtml, /class=["'][^"']*profile-hero[^"']*["']/);
  assert.match(indexHtml, /class=["'][^"']*post-card[^"']*["']/);
  assert.match(indexHtml, /分钟阅读/);
  assert.doesNotMatch(indexHtml, /class=["']readmore["']/);
  assert.doesNotMatch(indexHtml, /id=["']sidebar["']/);

  // Archive page renders single-page stats overview and collapsible year timeline without hardcoded #666 styles
  const archiveHtml = fs.readFileSync(path.join(publicDir, 'archives', 'index.html'), 'utf8');
  assert.match(archiveHtml, /class=["'][^"']*archive-stats[^"']*["']/);
  assert.match(archiveHtml, /总文章数/);
  assert.match(archiveHtml, /年份跨度/);
  assert.match(archiveHtml, /累计字数/);
  assert.match(archiveHtml, /<details class=["'][^"']*archive-year[^"']*["'] open/);
  assert.doesNotMatch(archiveHtml, /color:#666/i);
  assert.equal(fs.existsSync(path.join(publicDir, 'archives', 'page', '2', 'index.html')), false);

  // Article detail page keeps monitor-compatible <title>, reading metadata, and card-based post-nav
  assert.match(postHtml, /<title>[^<]+\|\s*小远的blog<\/title>/);
  assert.match(postHtml, /class=["'][^"']*article-detail[^"']*["']/);
  assert.match(postHtml, /class=["'][^"']*post-nav__card[^"']*["']/);

  // About page stays clean without Giscus comment box
  const aboutHtml = fs.readFileSync(path.join(publicDir, 'about', 'index.html'), 'utf8');
  assert.doesNotMatch(aboutHtml, /id=["']giscus-comments["']/);

  // M7: Transparent PNG avatar, zero-dependency copycode (no unpkg toastr/clipboard), and custom 404 page
  assert.match(indexHtml, /\/img\/mario-avatar\.png/);
  const avatarPng = fs.readFileSync(path.join(publicDir, 'img', 'mario-avatar.png'));
  assert.equal(avatarPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(avatarPng[25], 6, 'expected RGBA colorType=6 transparent PNG avatar');

  assert.doesNotMatch(postHtml, /unpkg\.com\/toastr/);
  assert.doesNotMatch(postHtml, /unpkg\.com\/clipboard/);
  const copyCss = fs.readFileSync(path.join(publicDir, 'css', 'copycode.css'), 'utf8');
  assert.match(copyCss, /\.code-header\b/);
  assert.match(copyCss, /\.code-copy-btn\b/);

  const notFoundHtml = fs.readFileSync(path.join(publicDir, '404.html'), 'utf8');
  assert.match(notFoundHtml, /class=["'][^"']*not-found-panel[^"']*["']/);
  assert.match(notFoundHtml, /返回博客首页/);
  assert.doesNotMatch(notFoundHtml, /id=["']giscus-comments["']/);

  // M8: Dual TOC structure (mobile inline collapsible + desktop sticky rail) and scroll-spy script
  const tocPostPath = path.join(publicDir, 'rds-ha-failover-design');
  assert.equal(fs.statSync(tocPostPath).isFile(), true, 'expected rds-ha-failover-design post HTML');
  const tocPostHtml = fs.readFileSync(tocPostPath, 'utf8');
  assert.match(tocPostHtml, /class=["'][^"']*article-layout--with-toc[^"']*["']/);
  assert.match(tocPostHtml, /class=["'][^"']*article-toc--inline[^"']*["']/);
  assert.match(tocPostHtml, /class=["'][^"']*article-toc-rail[^"']*["']/);
  assert.match(tocPostHtml, /\/js\/toc-spy\.js/);

  const builtStyleCss = fs.readFileSync(path.join(publicDir, 'css', 'style.css'), 'utf8');
  assert.match(builtStyleCss, /scroll-margin-top:\s*78px/);
  assert.match(builtStyleCss, /@media screen and \(min-width:\s*1260px\)/);

  // M9: Local search.json without Notion privacy leakage, non-Google header search, and homepage category pills
  assert.doesNotMatch(indexHtml, /https:\/\/www\.google\.com\/search/);
  assert.match(indexHtml, /id=["']local-search-input["']/);
  assert.match(indexHtml, /data-category-bar/);
  assert.match(indexHtml, /\/js\/local-search\.js\?v=2\.1\.0/);

  const searchJsonRaw = fs.readFileSync(path.join(publicDir, 'search.json'), 'utf8');
  assert.doesNotMatch(searchJsonRaw, /notion_id|notion_hash/);
  const searchEntries = JSON.parse(searchJsonRaw);
  assert.equal(Array.isArray(searchEntries), true);
  assert.ok(searchEntries.length >= 38, 'expected all 38 published posts in search.json');
  assert.ok(searchEntries.every(item => item.title && item.url && item.category));
});
