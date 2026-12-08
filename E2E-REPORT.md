# 端到端回归报告（改良项 3）

- 日期：2026-12-08（Asia/Shanghai）
- 入口：`npm run test:e2e` → `tests/run-all.cjs`（自动起/杀本地 serve 8170）
- 环境：Windows + 本机 Edge（headless）+ playwright-core（借部落工程 node_modules）；后台页节流对策＝Node 侧轮询 + bringToFront
- 结果：**53 过 / 0 败，RUN-ALL ALL PASS**

| 套件 | 目标 | 断言 | 结果 |
| --- | --- | --- | --- |
| 冒烟·本地 | http://localhost:8170/ | 20 | ALL PASS |
| 冒烟·线上 | https://feng0822.github.io/chess.ai/ | 20 | ALL PASS |
| 联机·双人 | 托管镜像 chess-live.html（双隔离上下文） | 13 | ALL PASS |

## 冒烟覆盖（每套 20 断言）

1. 加载健康：棋盘就绪、无登录墙（loginMask 隐藏）、0 页面错误、0 意外失败请求（失效 Supabase 项目的请求失败属预期降级，单独豁免）
2. AI 对弈流程：真实鼠标点选走子→引擎应招；悔棋撤销玩家+AI 两手；提示不落子；复盘入口＝棋谱列表点手（live 态四复盘按钮禁用属设计）→ rvFirst 开局 / rvPrev 回退 / rvLive 回当前；重开复位；换边黑方时 AI 红先开；换回红方复位
3. 存档续盘：中局 localStorage 存档写入；重载出现续盘条；续盘恢复局面逐格一致
4. 离线可玩：SW 接管页面；断网重载后从 SW 缓存加载引擎并继续走子+应招（二次访问口径）
5. 联机 origin 门槛：非白名单域打开联机弹窗显示镜像提示（指向 chess-live.html）且创建/加入禁用
6. 全程 0 页面错误复核

## 联机覆盖（13 断言）

建房 6 位码 / 加房执黑 / 红着接受 / 黑方同步 / 服务端拒非轮次（NOT_YOUR_TURN，直连 rpc）/ 黑着接受 / 红方同步 / 轮次回转 / 中局无 desync / 认输红胜 / 黑方见终局 / 服务端拒终局后走子（NOT_PLAYING）/ 重载清理终局会话

## 本轮测试侧修正（非产品 bug）

- 引擎加载遮罩会拦截点击：所有加载/重载后先等 `#loading-overlay` 隐藏再操作
- 复盘入口是棋谱列表 `.mg[data-i]` 点手；序号格 `.mg-no` 无 handler，选择器须带 `[data-i]`
- 离线段着法须合法：炮(7,4)→(4,4) 被自家兵(6,4) 挡路属非法；改兵(6,4)→(5,4)

## 已知边界（记录不修）

- 首次访问时 4MB NNUE `.data` 在 SW 接管前下载完，不进缓存；故"首访即断网重载"引擎初始化失败，页面给出「使用本地 AI 对弈」手动降级按钮（设计内）。二次访问起 `.data` 入 CacheFirst 缓存，离线全功能——冒烟按二次访问口径断言
- E2E 依赖本机 Edge 与部落工程 playwright-core，不入 CI；CI 保留语法门 + 14 单测

## 原始日志

见同目录 `tests/` 运行输出；本次终验日志摘要：

```
===== 汇总 =====
PASS 冒烟·本地 localhost:8170  (20 过 / 0 败)
PASS 冒烟·线上 github.io  (20 过 / 0 败)
PASS 联机·托管镜像双人  (13 过 / 0 败)
断言合计: 53 过 / 0 败
RUN-ALL ALL PASS
```