/* eslint-disable */
// 补测 T14（装件互斥）：测试库 express_trace_ui_test
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', '_review', 'page-evidence-20261215', 'write');
const BASE = 'http://localhost:5173';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async open() {
    const r = await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' });
    const t = await r.json();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const p = new Page(ws);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && p.pending.has(m.id)) { const { resolve, reject } = p.pending.get(m.id); p.pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); }
    };
    await p.send('Page.enable'); await p.send('Runtime.enable');
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    return p;
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); } }, 20000); }); }
  async eval(e) { const r = await this.send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 200)); return r.result ? r.result.value : undefined; }
  async goto(u, w = 'document.readyState==="complete"') { await this.send('Page.navigate', { url: u }); await this.waitFor(w); }
  async waitFor(e, t = 30000) { const t0 = Date.now(); while (Date.now() - t0 < t) { try { if (await this.eval(`!!(${e})`)) return; } catch (_) {} await sleep(150); } throw new Error('waitFor ' + e); }
  async setValue(sel, v) { const ok = await this.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; const proto = el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`); if (!ok) throw new Error('setValue ' + sel); }
  async clickText(sel, text) { const ok = await this.eval(`(() => { const el=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.textContent.trim()===${JSON.stringify(text)}); if(!el) return false; el.click(); return true; })()`); if (!ok) throw new Error('clickText ' + text); }
  async screenshot(name) { let shot; try { const m = await this.send('Page.getLayoutMetrics'); const h = Math.min(Math.ceil(m.cssContentSize.height || 1000), 7000); shot = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } }); } catch (_) {} if (!shot) shot = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64')); return name; }
}

(async () => {
  const page = await Page.open();
  const bagNo = 'BG202612150003';
  const orderInBag = 'ET20261117000003'; // 已在封袋 BG202612150001 中
  const results = [];
  const rec = (id, status, detail, shot) => { results.push({ id, status, detail, screenshot: shot || null }); console.log(`[${status}] ${id} :: ${detail}`); };
  try {
    await page.goto(BASE + '/bags/' + bagNo, 'document.querySelector("input[placeholder=\\"订单编号 ET...\\"]")');
    await sleep(300);
    await page.setValue('input[placeholder="订单编号 ET..."]', orderInBag);
    await page.clickText('button', '装件');
    await page.waitFor('document.querySelector(".error-text")');
    await sleep(300);
    const info = await page.eval(`({ error: (document.querySelector('.error-text')||{}).innerText||'', count: document.querySelectorAll('.order-list li:not(.muted)').length })`);
    const shot = await page.screenshot('t14-40903.png');
    rec('T14-1', /40903|已在袋|已在其他袋/.test(info.error) ? 'pass' : 'fail', `装入已在袋 ${orderInBag} 的订单被拒，红字：${info.error.trim()}`, shot);
    rec('T14-2', info.count === 1 ? 'pass' : 'fail', `装件清单未变（仍为 1 项：ET20261117000002）`, shot);
  } catch (e) { rec('T14', 'blocked', String(e).slice(0, 300)); }
  fs.writeFileSync(path.join(OUT, 't14-results.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
