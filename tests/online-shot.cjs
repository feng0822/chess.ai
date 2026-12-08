// 联机对局实截：双上下文走两步后截红方视角，供交付目检。
const path = require('path');
const TRIBE = 'C:\\Users\\feng\\Doubao\\chats\\2026-11-24\\new-chat\\primitive-tribe-game';
const { chromium } = require(path.join(TRIBE, 'node_modules', 'playwright-core'));
const BASE = 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/chess-online.html';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = process.argv[2] || path.join(__dirname, 'online-shot.png');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const A = await (await browser.newContext()).newPage();
  const B = await (await browser.newContext()).newPage();
  await A.setViewportSize({ width: 1280, height: 900 });
  await A.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await B.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 60; i++) { if (await A.evaluate(() => !!window.__chessOnline)) break; await sleep(500); }
  for (let i = 0; i < 60; i++) { if (await B.evaluate(() => !!window.__chessOnline)) break; await sleep(500); }
  const room = await A.evaluate(() => window.__chessOnline.create());
  await B.bringToFront();
  await B.evaluate((c) => window.__chessOnline.join(c), room.code);
  await A.bringToFront();
  await sleep(2500);
  await A.evaluate(() => window.__chessOnline.move(7, 7, 7, 4));
  await B.bringToFront();
  await sleep(2500);
  await B.evaluate(() => window.__chessOnline.move(0, 7, 2, 6));
  await A.bringToFront();
  await sleep(3000);
  await A.screenshot({ path: OUT });
  console.log('SHOT ' + OUT + ' room=' + room.code);
  await browser.close();
})().catch((e) => { console.log('SHOT ERROR ' + (e && e.message || e)); process.exit(1); });