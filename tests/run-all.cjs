// 统一 E2E 入口（改良项 3）：与部落 tests/run-all.js 口径对齐——逐条 PASS/FAIL + 套件汇总 + 总断言数。
// 用法: npm run test:e2e   （= 本地冒烟 + 线上冒烟 + 联机双人 E2E）
// 本地冒烟自动起 scripts/serve.mjs（8170），结束即杀。
const { spawn } = require('child_process');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runSuite(name, args) {
  return new Promise((resolve) => {
    console.log('\n===== ' + name + ' =====');
    const child = spawn(process.execPath, args, { cwd: ROOT });
    let pass = 0, fail = 0, tail = [];
    const eat = (buf) => {
      const text = buf.toString('utf8');
      process.stdout.write(text);
      for (const line of text.split(/\r?\n/)) {
        if (/^PASS /.test(line)) pass++;
        if (/^FAIL /.test(line)) fail++;
        if (line.trim()) tail.push(line.trim());
      }
    };
    child.stdout.on('data', eat);
    child.stderr.on('data', eat);
    child.on('close', (code) => resolve({ name, pass, fail, code, tail: tail.slice(-3) }));
  });
}

async function waitPort(port, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const ok = await new Promise((r) => {
      const req = require('http').get({ host: '127.0.0.1', port, path: '/' }, (res) => { res.resume(); r(true); });
      req.on('error', () => r(false));
      req.setTimeout(1500, () => { req.destroy(); r(false); });
    });
    if (ok) return true;
    await sleep(400);
  }
  return false;
}

(async () => {
  const serve = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: ROOT, stdio: 'ignore' });
  const up = await waitPort(8170);
  if (!up) { console.log('RUN-ALL ERROR: local serve 8170 not up'); serve.kill(); process.exit(1); }
  const results = [];
  results.push(await runSuite('冒烟·本地 localhost:8170', ['tests/smoke-e2e.cjs', 'http://localhost:8170/']));
  results.push(await runSuite('冒烟·线上 github.io', ['tests/smoke-e2e.cjs', 'https://feng0822.github.io/chess.ai/']));
  results.push(await runSuite('联机·托管镜像双人', ['tests/online-e2e.cjs']));
  serve.kill();
  const totalPass = results.reduce((s, r) => s + r.pass, 0);
  const totalFail = results.reduce((s, r) => s + r.fail, 0);
  console.log('\n===== 汇总 =====');
  for (const r of results) console.log((r.code === 0 && r.fail === 0 ? 'PASS ' : 'FAIL ') + r.name + '  (' + r.pass + ' 过 / ' + r.fail + ' 败)');
  console.log('断言合计: ' + totalPass + ' 过 / ' + totalFail + ' 败');
  const allOk = totalFail === 0 && results.every((r) => r.code === 0);
  console.log(allOk ? 'RUN-ALL ALL PASS' : 'RUN-ALL FAIL');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.log('RUN-ALL ERROR ' + ((e && e.message) || e)); process.exit(1); });