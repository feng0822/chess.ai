// 人人联机 E2E：两个隔离浏览器上下文（独立匿名身份）在托管镜像上真实对局。
// 用法: node tests/online-e2e.js [baseUrl]
// 默认 baseUrl = CloudBase 托管镜像（白名单 origin）。依赖部落工程的 playwright-core。
const path = require('path');
const TRIBE = 'C:\\Users\\feng\\Doubao\\chats\\2026-11-24\\new-chat\\primitive-tribe-game';
const { chromium } = require(path.join(TRIBE, 'node_modules', 'playwright-core'));

const BASE = process.argv[2] || 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/chess-live.html';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const perrs = [];

async function waitState(page, pred, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await page.evaluate(() => window.__chessOnline.state());
    if (pred(s)) return s;
    await sleep(400);
  }
  throw new Error('waitState timeout: ' + JSON.stringify(await page.evaluate(() => window.__chessOnline.state())));
}

// 后台页 raf/定时器会被节流，故用 Node 侧轮询 + evaluate 等待钩子
async function waitHook(page, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(() => !!window.__chessOnline)) return;
    await sleep(500);
  }
  const dbg = await page.evaluate(() => ({ hook: !!window.__chessOnline, emb: !!window.__embWorkerUrl, rules: !!window.__embRulesUrl, rs: document.readyState })).catch((e) => String(e));
  throw new Error('waitHook timeout errs=' + perrs.join(' | ') + ' url=' + page.url() + ' dbg=' + JSON.stringify(dbg));
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const A = await ctxA.newPage();
  const B = await ctxB.newPage();
  const fails = [];
  A.on('pageerror', (e) => perrs.push('A ' + String(e && e.message || e).slice(0,200)));
  B.on('pageerror', (e) => perrs.push('B ' + String(e && e.message || e).slice(0,200)));
  const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

  await A.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  console.log('A loaded');
  await B.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  console.log('B loaded');
  await waitHook(A);
  console.log('A hook');
  await waitHook(B);
  console.log('B hook');

  // 创建房间（A 执红）
  await A.bringToFront();
  const room = await A.evaluate(() => window.__chessOnline.create());
  ok('create room code=6', typeof room.code === 'string' && room.code.length === 6);
  // B 加入（执黑）
  await B.bringToFront();
  const joined = await B.evaluate((code) => window.__chessOnline.join(code), room.code);
  ok('join side=black', joined.side === 'black');
  await A.bringToFront();
  await waitState(A, (s) => s.online && s.online.status === 'playing');
  await waitState(B, (s) => s.online && s.online.status === 'playing');

  // 红先走：炮二平五 (7,7)->(7,4)；黑应：马8进7 (0,7)->(2,6)
  const m1 = await A.evaluate(() => window.__chessOnline.move(7, 7, 7, 4));
  ok('red move accepted', m1 === true);
  await B.bringToFront();
  await waitState(B, (s) => s.online && s.online.appliedPly >= 1);
  const sb = await B.evaluate(() => window.__chessOnline.state());
  ok('B board synced炮', sb.board[7][4] === '2:6');
  // 服务端轮次权威：红方在非轮次时直接 rpc 推子应被拒（NOT_YOUR_TURN）
  const oot = await A.evaluate(async () => {
    const s = window.__chessOnline.state();
    try { await window.__chessOnline.rpc('chess_push_move', { p_room: s.online.roomId, p_sr: 7, p_sc: 4, p_tr: 7, p_tc: 5 }); return 'accepted'; }
    catch (e) { return String((e && e.message) || e); }
  });
  ok('server rejects out-of-turn', /NOT_YOUR_TURN/.test(oot));
  await B.bringToFront();
  const m2 = await B.evaluate(() => window.__chessOnline.move(0, 7, 2, 6));
  ok('black move accepted', m2 === true);
  await A.bringToFront();
  await waitState(A, (s) => s.online && s.online.appliedPly >= 2);
  const sa = await A.evaluate(() => window.__chessOnline.state());
  ok('A board synced马', sa.board[2][6] === '1:2');
  ok('turn back to red', sa.turnRed === true);
  ok('no desync mid-game', sa.online.desync === false);

  // 认输终局：B 认输 → A 侧红胜
  await B.bringToFront();
  await B.evaluate(() => window.__chessOnline.resign());
  await A.bringToFront();
  await waitState(A, (s) => s.gameOver === true);
  const fa = await A.evaluate(() => window.__chessOnline.state());
  ok('resign -> red wins', fa.gameResult === 'red');
  await B.bringToFront();
  await waitState(B, (s) => s.gameOver === true);
  const fb = await B.evaluate(() => window.__chessOnline.state());
  ok('B sees finished', fb.gameOver === true && fb.gameResult === 'red');

  // 服务端状态权威：终局后直接 rpc 推子应被拒（NOT_PLAYING）
  await A.bringToFront();
  const rej = await A.evaluate(async () => {
    const s = window.__chessOnline.state();
    try { await window.__chessOnline.rpc('chess_push_move', { p_room: s.online.roomId, p_sr: 7, p_sc: 4, p_tr: 7, p_tc: 5 }); return 'accepted'; }
    catch (e) { return String((e && e.message) || e); }
  });
  ok('server rejects post-finish move', /NOT_PLAYING/.test(rej));

  // 重连：终局房间凭 session 重连时应清理会话并回到单机态
  await A.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitHook(A);
  await sleep(4000);
  const ra = await A.evaluate(() => window.__chessOnline.state());
  ok('finished session cleared on reload', ra.online === null);

  await browser.close();
  console.log(fails.length ? 'E2E FAIL: ' + fails.join(', ') : 'E2E ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log('E2E ERROR ' + (e && e.message || e)); process.exit(1); });
