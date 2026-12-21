#!/usr/bin/env node
/**
 * build-site.mjs — syncs the website with the React Native app's real data.
 *
 * Reads (read-only) from the app:
 *   src/constants/{schemesData,mandiData,diseasesData,advisoryData}.js
 *   src/api/dashboardApi.js        (DEFAULT_FEATURES = the Home "All Features" grid)
 *   src/screens/ExpertHelpScreen.js (HELPLINES)
 *   src/locales/{en,hi,gu,tl}.json  (all copy: schemes, FAQ, terms, disclaimer, alerts)
 *   PRIVACY_POLICY.html             (the published privacy policy)
 *
 * Writes (inside website/ only):
 *   data/app-data.js, privacy.html, terms.html, disclaimer.html
 *
 * Usage:  node website/tools/build-site.mjs
 * Re-run it whenever the app's constants or locale files change.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..');
const ROOT = path.resolve(SITE, '..');
const SRC = path.join(ROOT, 'src');

const LANGS = ['en', 'hi', 'gu', 'tl'];
const read = (p) => fs.readFileSync(p, 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── Loaders ──────────────────────────────────────────────────────────────────
async function loadModule(file) {
  const src = read(file);
  return import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
}

/** Extract a top-level array literal that follows `marker` and evaluate it. */
function sliceArray(file, marker) {
  const src = read(file);
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`${marker} not found in ${file}`);
  const open = src.indexOf('[', start);
  let depth = 0, inStr = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') i++; else if (c === inStr) inStr = null; continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = c; continue; }
    if (c === '[') depth++;
    if (c === ']' && --depth === 0) return new Function('return ' + src.slice(open, i + 1))();
  }
  throw new Error('unterminated array for ' + marker);
}

const locales = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(path.join(SRC, 'locales', `${l}.json`)))]));
/** Translate one key into every language, falling back to English like the app does. */
const tr = (key) => Object.fromEntries(LANGS.map((l) => [l, locales[l][key] ?? locales.en[key] ?? '']));

// ── Gather data ──────────────────────────────────────────────────────────────
const { SCHEMES, SCHEME_CATEGORIES } = await loadModule(path.join(SRC, 'constants/schemesData.js'));
const { MANDI_DATA } = await loadModule(path.join(SRC, 'constants/mandiData.js'));
const { DISEASES } = await loadModule(path.join(SRC, 'constants/diseasesData.js'));
const { ADVISORY_CROPS, ADVISORY_CROP_ICONS } = await loadModule(path.join(SRC, 'constants/advisoryData.js'));
const features = sliceArray(path.join(SRC, 'api/dashboardApi.js'), 'export const DEFAULT_FEATURES');
const helplines = sliceArray(path.join(SRC, 'screens/ExpertHelpScreen.js'), 'const HELPLINES');

const langSelect = sliceArray(path.join(SRC, 'screens/LanguageSelectScreen.js'), 'const LANGUAGES');

const FAQ_ICONS = ['🌤️', '🌱', '📍', '🔔', '🌐', '🔒'];
const data = {
  languages: LANGS.map((code) => {
    const meta = langSelect.find((l) => l.code === code) || {};
    return {
      code,
      label: meta.label || code,
      sublabel: meta.sublabel || code,
      greeting: locales[code].greetingMorning,
      tagline: locales[code].tagline,
    };
  }),
  // Home-screen "All Features" grid (name resolved from the app's own labelKey)
  modules: features
    .filter((m) => m.enabled)
    .sort((a, b) => a.order - b.order)
    .map((m) => ({ id: m.id, icon: m.icon, color: m.color, bg: m.bg, screen: m.screen, label: tr(m.labelKey) })),
  schemeCategories: SCHEME_CATEGORIES,
  schemes: SCHEMES.map((s) => ({
    id: s.id, category: s.category, icon: s.icon, color: s.color, accent: s.accent, link: s.link,
    title: tr(s.titleKey), desc: tr(s.descKey), amount: tr(s.amountKey), eligibility: tr(s.eligibilityKey),
  })),
  mandi: MANDI_DATA,
  // The app ships these records as a bundled/offline fallback. Hindi/Gujarati treatment
  // text in the bundle is partly corrupted, so the site only uses localized *names*.
  diseases: DISEASES,
  advisory: { crops: ADVISORY_CROPS, icons: ADVISORY_CROP_ICONS },
  helplines: helplines.map(({ id, name, nameHi, nameGu, number, tel, desc, descHi, descGu, hours }) => ({
    id, number, tel, hours,
    name: { en: name, hi: nameHi, gu: nameGu, tl: name },
    desc: { en: desc, hi: descHi, gu: descGu, tl: desc },
  })),
  alerts: Object.fromEntries(
    ['heatWaveAlert', 'extremeHeatAlert', 'heavyRainAlert', 'frostAlert', 'strongWindAlert', 'highTempAlert', 'moderateRainAlert']
      .map((k) => [k, tr(k)]),
  ),
  faq: [1, 2, 3, 4, 5, 6].map((n, i) => ({ icon: FAQ_ICONS[i], q: tr(`faqQ${n}`), a: tr(`faqA${n}`) })),
};

fs.writeFileSync(
  path.join(SITE, 'data/app-data.js'),
  '/* AUTO-GENERATED by website/tools/build-site.mjs from the app source. Do not edit by hand. */\n' +
    'window.HANARAD_DATA = ' + JSON.stringify(data) + ';\n',
);

// ── Page chrome shared by the legal pages ────────────────────────────────────
const PLAY = 'https://play.google.com/store/apps/details?id=com.hanapaltform.farmerapp';

const head = (title, desc) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)} | HANARAD Farmer-Companion</title>
  <meta name="description" content="${esc(desc)}" />
  <meta name="theme-color" content="#14532D" />
  <link rel="icon" type="image/png" href="assets/favicon-64.png" />
  <link rel="stylesheet" href="style.css" />
  <script>document.documentElement.classList.add('js');</script>
</head>`;

const nav = `<nav class="navbar scrolled" id="navbar" aria-label="Main">
    <div class="nav-container">
      <a class="nav-brand" href="index.html" aria-label="HANARAD Farmer-Companion home">
        <img class="nav-logo" src="assets/logo-192.png" alt="" width="40" height="40" />
        <span class="nav-brand-text"><span class="nav-name">HANARAD</span><span class="nav-sub">Farmer-Companion</span></span>
      </a>
      <ul class="nav-links" id="nav-links">
        <li><a href="index.html#features">Features</a></li>
        <li><a href="index.html#weather">Weather</a></li>
        <li><a href="index.html#tools">Tools</a></li>
        <li><a href="index.html#market">Market</a></li>
        <li><a href="index.html#schemes">Schemes</a></li>
        <li><a href="index.html#support">Support</a></li>
        <li><a href="${PLAY}" target="_blank" rel="noopener noreferrer" class="nav-cta">Download App</a></li>
      </ul>
      <div class="nav-actions">
        <button class="nav-hamburger" id="nav-hamburger" type="button" aria-label="Toggle menu" aria-expanded="false" aria-controls="nav-links"><span></span><span></span><span></span></button>
      </div>
    </div>
  </nav>`;

const footer = `<footer class="footer">
    <div class="container">
      <div class="footer-top">
        <div class="footer-brand">
          <a class="footer-logo" href="index.html"><img src="assets/logo-192.png" alt="" width="44" height="44" /><span><span class="footer-name">HANARAD</span><span class="footer-tagline">Farmer-Companion</span></span></a>
          <p class="footer-desc">Smart Farming, Better Harvest. Weather from NASA POWER and Open-Meteo.</p>
        </div>
        <div class="footer-links">
          <div class="footer-col"><h4>App</h4><ul>
            <li><a href="index.html#features">Features</a></li>
            <li><a href="index.html#tools">Smart Tools</a></li>
            <li><a href="${PLAY}" target="_blank" rel="noopener noreferrer">Download</a></li></ul></div>
          <div class="footer-col"><h4>Legal</h4><ul>
            <li><a href="privacy.html">Privacy Policy</a></li>
            <li><a href="terms.html">Terms &amp; Conditions</a></li>
            <li><a href="disclaimer.html">Disclaimer</a></li></ul></div>
          <div class="footer-col"><h4>Contact</h4><ul>
            <li><a href="mailto:support@hanarad.app">support@hanarad.app</a></li>
            <li><a href="mailto:legal@hanarad.app">legal@hanarad.app</a></li></ul></div>
        </div>
      </div>
      <div class="footer-bottom"><p>© 2026 HANARAD Team. All rights reserved.</p></div>
    </div>
  </footer>`;

const legalPage = ({ title, sub, intro, body, extraHead = '', scripts = '' }) => `${head(title, intro.slice(0, 150))}
<body class="legal-body">
  <a class="skip-link" href="#main">Skip to content</a>
  ${nav}
  <header class="legal-hero">
    <div class="container">
      <img class="legal-logo" src="assets/logo-192.png" alt="HANARAD" width="80" height="80" />
      <h1>${esc(title)}</h1>
      <p class="legal-app">HANARAD Farmer-Companion</p>
      <p class="legal-sub">${sub}</p>
    </div>
  </header>
  <main id="main" class="container legal-main">
${extraHead}${body}
  </main>
  ${footer}
  <script src="script.js"></script>${scripts}
</body>
</html>
`;

// ── privacy.html — reuses the app's published PRIVACY_POLICY.html verbatim ───
{
  const html = read(path.join(ROOT, 'PRIVACY_POLICY.html'));
  const m = html.match(/<div class="container">([\s\S]*?)<\/div><!-- \/container -->/);
  if (!m) throw new Error('Could not locate policy body in PRIVACY_POLICY.html');
  const sub = (html.match(/<div class="subtitle">([\s\S]*?)<\/div>/) || [, ''])[1].trim();
  const body = m[1]
    .replace(/class="section-card"/g, 'class="legal-card"')
    .replace(/class="intro-banner"/g, 'class="legal-intro"')
    .replace(/<div class="card-header">/g, '<div class="legal-card-head">')
    .replace(/class="card-icon"/g, 'class="legal-card-icon"')
    .replace(/class="data-table"/g, 'class="legal-table"')
    .replace(/class="contact-box"/g, 'class="legal-contact"');
  // Wrap tables so they can scroll sideways on phones.
  const wrapped = body.replace(/<table class="legal-table"[^>]*>/g, (m) => `<div class="table-scroll">${m}`).replace(/<\/table>/g, '</table></div>');
  fs.writeFileSync(path.join(SITE, 'privacy.html'), legalPage({
    title: 'Privacy Policy', sub, intro: 'How HANARAD Farmer-Companion collects, uses and protects your information.', body: wrapped,
  }));
}

// ── terms.html / disclaimer.html — built from the app's locale files ─────────
function sectionsHtml(defs) {
  return defs.map(({ icon, k }) => {
    const t = tr(`${k}_title`), b = tr(`${k}_body`);
    return `    <section class="legal-card">
      <div class="legal-card-head"><span class="legal-card-icon" aria-hidden="true">${icon}</span><h2 data-i18n="${k}_title">${esc(t.en)}</h2></div>
      <p data-i18n="${k}_body">${esc(b.en)}</p>
    </section>`;
  }).join('\n');
}

const langBar = `    <div class="lang-switch legal-lang" role="group" aria-label="Language">
${data.languages.map((l, i) => `      <button type="button" class="lang-pill${i === 0 ? ' active' : ''}" data-lang="${l.code}" aria-pressed="${i === 0}">${esc(l.label)}</button>`).join('\n')}
    </div>
`;

function legalLocale(keys) {
  const out = {};
  for (const l of LANGS) { out[l] = {}; for (const k of keys) out[l][k] = locales[l][k] ?? locales.en[k] ?? ''; }
  return `<script>window.LEGAL_I18N=${JSON.stringify(out)};</script>\n  <script src="js/legal.js"></script>`;
}

{
  const defs = [
    { icon: '✅', k: 'tc_acceptance' }, { icon: '📱', k: 'tc_use' }, { icon: '🌦️', k: 'tc_weather' },
    { icon: '🌾', k: 'tc_agri' }, { icon: '🛒', k: 'tc_market' }, { icon: '©️', k: 'tc_ip' },
    { icon: '⚠️', k: 'tc_liability' }, { icon: '🔄', k: 'tc_changes' }, { icon: '⚖️', k: 'tc_governing' },
  ];
  const keys = ['termsTitle', 'tc_intro', 'lastUpdated', ...defs.flatMap((d) => [`${d.k}_title`, `${d.k}_body`])];
  const body = `    <div class="legal-intro"><p data-i18n="tc_intro">${esc(locales.en.tc_intro)}</p></div>\n${sectionsHtml(defs)}
    <section class="legal-card"><div class="legal-card-head"><span class="legal-card-icon" aria-hidden="true">📞</span><h2>Contact</h2></div>
      <div class="legal-contact"><h3>HANARAD Team</h3><a href="mailto:legal@hanarad.app">legal@hanarad.app</a></div></section>`;
  fs.writeFileSync(path.join(SITE, 'terms.html'), legalPage({
    title: 'Terms & Conditions', sub: `${esc(locales.en.lastUpdated)}: 1 January 2026`,
    intro: locales.en.tc_intro, body, extraHead: langBar, scripts: '\n  ' + legalLocale(keys),
  }).replace(/<h1>Terms &amp; Conditions<\/h1>/, '<h1 data-i18n="termsTitle">Terms &amp; Conditions</h1>'));
}

{
  const defs = [
    { icon: '🌾', k: 'disc_agri' }, { icon: '🌦️', k: 'disc_weather' },
    { icon: '🛒', k: 'disc_market' }, { icon: '🔒', k: 'disc_data' },
  ];
  const keys = ['disclaimerTitle', 'disc_subtitle', 'disc_intro', ...defs.flatMap((d) => [`${d.k}_title`, `${d.k}_body`])];
  const body = `    <div class="legal-intro"><p data-i18n="disc_intro">${esc(locales.en.disc_intro)}</p></div>\n${sectionsHtml(defs)}
    <p class="legal-links">See also: <a href="privacy.html">Privacy Policy</a> · <a href="terms.html">Terms &amp; Conditions</a></p>`;
  fs.writeFileSync(path.join(SITE, 'disclaimer.html'), legalPage({
    title: 'Disclaimer', sub: `<span data-i18n="disc_subtitle">${esc(locales.en.disc_subtitle)}</span>`,
    intro: locales.en.disc_intro, body, extraHead: langBar, scripts: '\n  ' + legalLocale(keys),
  }).replace(/<h1>Disclaimer<\/h1>/, '<h1 data-i18n="disclaimerTitle">Disclaimer</h1>'));
}

console.log('✓ website/data/app-data.js');
console.log('✓ website/privacy.html  website/terms.html  website/disclaimer.html');
console.log(`  schemes: ${data.schemes.length} · mandi markets: ${data.mandi.length} · diseases: ${data.diseases.length} · modules: ${data.modules.length} · FAQ: ${data.faq.length}`);
