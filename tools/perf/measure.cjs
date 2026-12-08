// 真实首屏计时（无节流、本机网络）：FCP / LCP / DCL / load，每站一次冷加载（新 context）
const path = require('path');
const TRIBE = 'C:\\Users\\feng\\Doubao\\chats\\2026-11-24\\new-chat\\primitive-tribe-game';
const { chromium } = require(path.join(TRIBE, 'node_modules', 'playwright-core'));
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URLS = [
  ['tribe-hosted', 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/index.html'],
  ['chess-main', 'https://feng0822.github.io/chess.ai/'],
  ['chess-mirror', 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/chess-live.html'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const out = [];
  for (const [name, url] of URLS) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    const wall = Date.now() - t0;
    const m = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] || {};
      const paints = performance.getEntriesByType('paint');
      const fcp = (paints.find((p) => p.name === 'first-contentful-paint') || {}).startTime || null;
      return { fcp, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, transfer: nav.transferSize, decoded: nav.decodedBodySize };
    });
    const lcp = await page.evaluate(() => new Promise((res) => {
      let last = 0;
      try {
        const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) last = e.startTime; });
        po.observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => { po.disconnect(); res(last || null); }, 2500);
      } catch (e) { res(null); }
    }));
    out.push({ name, url, wallMs: wall, ...m, lcp });
    await ctx.close();
  }
  await browser.close();
  console.log(JSON.stringify(out, null, 1));
})().catch((e) => { console.log('MEASURE ERROR ' + e.message); process.exit(1); });