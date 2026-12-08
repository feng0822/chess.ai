// 主站冒烟回归（改良项 3）：加载健康 / AI 对弈流程 / 存档续盘 / SW 离线可玩 / 联机 origin 门槛。
// 用法: node tests/smoke-e2e.cjs [baseUrl]   默认 http://localhost:8170/（npm run serve）
// 线上口径: node tests/smoke-e2e.cjs https://feng0822.github.io/chess.ai/
// 依赖部落工程的 playwright-core + 本机 Edge；后台页节流对策与 online-e2e 相同（Node 侧轮询）。
const path = require('path');
const TRIBE = 'C:\\Users\\feng\\Doubao\\chats\\2026-11-24\\new-chat\\primitive-tribe-game';
const { chromium } = require(path.join(TRIBE, 'node_modules', 'playwright-core'));

const BASE = process.argv[2] || 'http://localhost:8170/';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SAVE_KEY = 'xiangqi_current_v1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitHook(page, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(() => !!window.__chessOnline).catch(() => false)) return;
    await sleep(500);
  }
  throw new Error('waitHook timeout url=' + page.url());
}
// 引擎加载遮罩会拦截一切点击，必须等其隐藏（本地秒级、线上首载约 4MB）
async function waitEngine(page, timeout = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const hidden = await page.evaluate(() => {
      const el = document.getElementById('loading-overlay');
      return !el || getComputedStyle(el).display === 'none';
    }).catch(() => false);
    if (hidden) return;
    await sleep(500);
  }
  throw new Error('waitEngine timeout url=' + page.url());
}
async function waitSave(page, pred, timeout = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const n = await page.evaluate((k) => {
      try { const d = JSON.parse(localStorage.getItem(k) || 'null'); return d && d.moveRecords ? d.moveRecords.length : 0; }
      catch (e) { return -1; }
    }, SAVE_KEY).catch(() => -1);
    if (pred(n)) return n;
    await sleep(400);
  }
  throw new Error('waitSave timeout url=' + page.url());
}
async function waitState(page, pred, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await page.evaluate(() => window.__chessOnline.state()).catch(() => null);
    if (s && pred(s)) return s;
    await sleep(400);
  }
  throw new Error('waitState timeout url=' + page.url());
}
// 设计坐标(468x520, ox=oy=26, cell=52) → 屏幕坐标；红方视角不翻转
async function clickSq(page, r, c) {
  const box = await page.evaluate(() => {
    const cv = document.querySelector('#boardWrap canvas');
    const rect = cv.getBoundingClientRect();
    return { left: rect.left, top: rect.top, w: rect.width, h: rect.height };
  });
  const x = box.left + (26 + 52 * c) * (box.w / 468);
  const y = box.top + (26 + 52 * r) * (box.h / 520);
  await page.mouse.click(x, y);
}
async function movePair(page, sr, sc, tr, tc, expectLen) {
  await clickSq(page, sr, sc);
  await sleep(300);
  await clickSq(page, tr, tc);
  return waitSave(page, (n) => n >= expectLen);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const fails = [];
  const perrs = [];
  const reqfail = [];
  page.on('pageerror', (e) => perrs.push(String((e && e.message) || e).slice(0, 200)));
  page.on('requestfailed', (r) => reqfail.push(r.url()));
  page.on('dialog', (d) => d.accept().catch(() => {}));
  const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
  const isWhitelist = /(^|\.)tcloudbaseapp\.com$/.test(new URL(BASE).hostname);

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitHook(page);
  await page.bringToFront();
  await waitEngine(page);

  // A 加载健康
  const a = await page.evaluate(() => ({
    mask: getComputedStyle(document.getElementById('loginMask')).display,
    canvas: !!document.querySelector('#boardWrap canvas'),
  }));
  ok('board ready, no login wall', a.canvas && a.mask === 'none');
  ok('zero page errors', perrs.length === 0);
  // 可选登录的 Supabase 项目已失效，其请求失败属预期降级，不计入健康断言
  ok('no unexpected request failures', reqfail.filter((u) => !/supabase\.co/.test(u)).length === 0);

  // B AI 对弈流程
  await movePair(page, 7, 7, 7, 4, 2);
  ok('player move + AI reply', true);
  await page.click('#undoBtn');
  await waitSave(page, (n) => n === 0);
  ok('undo rewinds player+AI pair', true);
  await page.click('#hintBtn');
  await sleep(2500);
  const hintLen = await page.evaluate((k) => { try { return (JSON.parse(localStorage.getItem(k) || '{}').moveRecords || []).length; } catch (e) { return -1; } }, SAVE_KEY);
  ok('hint suggests without moving', hintLen === 0 && perrs.length === 0);
  await movePair(page, 7, 7, 7, 4, 2);
  // 复盘入口＝棋谱列表点某手（live 态四个复盘按钮均禁用，属设计）
  await page.click('#movesBtn');
  await sleep(300);
  await page.locator('#moveList .mg[data-i]').first().click();
  await sleep(400);
  ok('review entry via move list', await page.evaluate(() => !!document.querySelector('#moveList .mg.review')));
  await page.click('#rvFirst');
  await sleep(400);
  ok('rvFirst jumps to opening', await page.evaluate(() => window.__chessOnline.state().board[7][7] === '2:6'));
  await page.locator('#moveList .mg[data-i]').first().click();
  await sleep(300);
  await page.click('#rvPrev');
  await sleep(400);
  ok('rvPrev steps back', await page.evaluate(() => window.__chessOnline.state().board[7][7] === '2:6'));
  await page.locator('#moveList .mg[data-i]').last().click();
  await sleep(300);
  await page.click('#rvLive');
  await sleep(400);
  ok('rvLive returns to current', await page.evaluate(() => !document.querySelector('#moveList .mg.review') && window.__chessOnline.state().board[7][4] === '2:6'));
  await page.click('#movesBtn');
  await page.click('#restartBtn');
  await waitState(page, (s) => s.turnRed === true && s.board[7][7] === '2:6');
  ok('restart resets board', true);
  await page.selectOption('#sideSelect', '1');
  await waitSave(page, (n) => n >= 1);
  const bs = await waitState(page, (s) => s.turnRed === false);
  ok('side switch: AI opens as red', bs.turnRed === false);
  await page.selectOption('#sideSelect', '2');
  await waitState(page, (s) => s.turnRed === true && s.board[7][7] === '2:6');
  ok('switch back to red resets', true);

  // C 存档 / 续盘
  await movePair(page, 7, 7, 7, 4, 2);
  const snap = await page.evaluate(() => window.__chessOnline.state().board);
  ok('mid-game save written', await page.evaluate((k) => !!localStorage.getItem(k), SAVE_KEY));
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitHook(page);
  await waitEngine(page);
  await sleep(1500);
  ok('reload offers resume bar', await page.evaluate(() => document.getElementById('resumeBar').classList.contains('show')));
  await page.click('#resumeYes');
  const rs = await waitState(page, (s) => JSON.stringify(s.board) === JSON.stringify(snap));
  ok('resume restores position', JSON.stringify(rs.board) === JSON.stringify(snap));

  // D SW 离线可玩
  const t0 = Date.now();
  let controlled = false;
  while (Date.now() - t0 < 30000) {
    controlled = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller)).catch(() => false);
    if (controlled) break;
    await sleep(500);
  }
  ok('service worker controls page', controlled);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitHook(page);
  await page.bringToFront();
  await waitEngine(page);
  await page.click('#resumeYes');
  await sleep(600);
  await movePair(page, 6, 4, 5, 4, 4);
  ok('offline reload + AI move from SW cache', true);
  await ctx.setOffline(false);

  // E 联机 origin 门槛（非白名单域）
  if (!isWhitelist) {
    await page.click('#onlineBtn');
    await sleep(600);
    const g = await page.evaluate(() => ({
      note: getComputedStyle(document.getElementById('onlineOriginNote')).display,
      href: document.getElementById('onlineMirrorLink').href,
      createDis: document.getElementById('onlineCreateBtn').disabled,
      joinDis: document.getElementById('onlineJoinBtn').disabled,
    }));
    ok('online gate: mirror note + disabled create/join', g.note !== 'none' && /chess-live\.html$/.test(g.href) && g.createDis && g.joinDis);
    await page.click('#onlineCloseBtn');
  }

  ok('zero page errors (full run)', perrs.length === 0);
  await browser.close();
  console.log(fails.length ? 'SMOKE FAIL: ' + fails.join(', ') : 'SMOKE ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log('SMOKE ERROR ' + ((e && e.message) || e)); process.exit(1); });