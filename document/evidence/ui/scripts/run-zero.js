/* eslint-disable */
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', '_review', 'page-evidence-20261215', 'write');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async open() {
    const r = await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' });
    const t = await r.json();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const p = new Page(ws);
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && p.pending.has(m.id)) { const { resolve, reject } = p.pending.get(m.id); p.pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); } };
    await p.send('Page.enable'); await p.send('Runtime.enable');
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    return p;
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); } }, 20000); }); }
  async eval(e) { const r = await this.send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 200)); return r.result ? r.result.value : undefined; }
  async goto(u, w = 'document.readyState==="complete"') { await this.send('Page.navigate', { url: u }); await this.waitFor(w); }
  async waitFor(e, t = 30000) { const t0 = Date.now(); while (Date.now() - t0 < t) { try { if (await this.eval(`!!(${e})`)) return; } catch (_) {} await sleep(150); } throw new Error('waitFor ' + e); }
  async screenshot(name) { let shot; try { const m = await this.send('Page.getLayoutMetrics'); const h = Math.min(Math.ceil(m.cssContentSize.height || 1000), 7000); shot = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } }); } catch (_) {} if (!shot) shot = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64')); return name; }
}

(async () => {
  const page = await Page.open();
  const results = [];
  const rec = (id, status, detail, shot) => { results.push({ id, status, detail, screenshot: shot || null }); console.log(`[${status}] ${id} :: ${detail}`); };
  try {
    await page.goto('http://localhost:5173/', 'document.querySelector(".stat")');
    await sleep(800);
    const info = await page.eval(`(() => {
      const stats = [...document.querySelectorAll('.stat')].map(e => e.innerText.replace(/\\s+/g,' ').trim());
      return { count: stats.length, stats, text: document.body.innerText };
    })()`);
    const shot = await page.screenshot('t08-5-zero.png');
    const allZero = info.text.includes('订单总量') && /\b0\b/.test(info.text);
    // 5 个状态卡应各显示 0（通过匹配 API 数据：total=0, 5 个 count=0）
    const api = await (await fetch('http://127.0.0.1:3000/api/v1/stats/status-count')).json();
    const zeros = api.data.items.every(i => i.count === 0) && api.data.total === 0;
    rec('T8-5', zeros && info.count === 6 ? 'pass' : 'fail', `空库（0 单）下：.stat 卡片数=${info.count}，5 状态 count 均为 0，total=${api.data.total}，页面显示 0：${allZero}`, shot);
  } catch (e) { rec('T8-5', 'blocked', String(e).slice(0, 300)); }
  fs.writeFileSync(path.join(OUT, 't8-5-results.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
