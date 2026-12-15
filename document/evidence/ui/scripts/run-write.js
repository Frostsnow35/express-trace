/* eslint-disable */
// 写入类页面走查（针对测试库 express_trace_ui_test；通过正常页面/API 业务流程写入）
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '_review', 'page-evidence-20261215', 'write');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5173';
const API = 'http://127.0.0.1:3000/api/v1';
const CDP = 'http://127.0.0.1:9222';
const ORDER_A_TIME1 = '2026-12-15T10:00:00+08:00'; // API 推进
const ORDER_A_TIME3 = '2026-12-15T10:30';
const ORDER_A_TIME5 = '2026-12-15T09:00';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async open() {
    const r = await fetch(CDP + '/json/new?about:blank', { method: 'PUT' });
    const t = await r.json();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const p = new Page(ws);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && p.pending.has(m.id)) {
        const { resolve, reject } = p.pending.get(m.id);
        p.pending.delete(m.id);
        if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result);
      }
    };
    await p.send('Page.enable');
    await p.send('Runtime.enable');
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    return p;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 20000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result ? r.result.value : undefined;
  }
  async goto(url, waitExpr = 'document.readyState==="complete"') {
    await this.send('Page.navigate', { url });
    await this.waitFor(waitExpr);
  }
  async waitFor(expr, timeout = 30000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await this.eval(`!!(${expr})`)) return true; } catch (e) { /* keep waiting */ }
      await sleep(150);
    }
    throw new Error('waitFor timeout: ' + expr);
  }
  async setValue(selector, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error('setValue: not found ' + selector);
  }
  async setSelect(selector, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error('setSelect: not found ' + selector + '=' + value);
  }
  async click(selector) {
    const ok = await this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('click: not found ' + selector);
  }
  async clickText(selector, text) {
    const ok = await this.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.trim() === ${JSON.stringify(text)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('clickText: not found ' + selector + ' :: ' + text);
  }
  async text() { return this.eval('document.body.innerText'); }
  async screenshot(name) {
    let shot;
    try {
      const m = await this.send('Page.getLayoutMetrics');
      const h = Math.min(Math.ceil(m.cssContentSize.height || 1000), 7000);
      shot = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } });
    } catch (e) { /* fallback */ }
    if (!shot) shot = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
    return name;
  }
}

async function apiGet(p) {
  const r = await fetch(API + '/' + p);
  return await r.json();
}
async function apiPost(p, body) {
  const r = await fetch(API + '/' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
}

const results = [];
function rec(id, status, detail, shot) {
  results.push({ id, status, detail, screenshot: shot || null });
  console.log(`[${status}] ${id} :: ${detail}`);
}

async function fillOrderForm(page) {
  const fill = async (sel, idx, val) => {
    const ok = await page.eval(`(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})]; const el=els[${idx}]; if(!el) return false;
      const proto = el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(el, ${JSON.stringify(val)});
      el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    if (!ok) throw new Error('fill not found ' + sel + '[' + idx + ']');
  };
  await fill('input[placeholder="收件 / 寄件人姓名"]', 0, '测试寄件人');
  await fill('input[placeholder="联系电话"]', 0, '13800000001');
  await fill('textarea[placeholder="省市区 + 详细地址"]', 0, '测试地址一号');
  await fill('input[placeholder="收件 / 寄件人姓名"]', 1, '测试收件人');
  await fill('input[placeholder="联系电话"]', 1, '13900000002');
  await fill('textarea[placeholder="省市区 + 详细地址"]', 1, '测试地址二号');
  await fill('input[placeholder="0.0"]', 0, '1.5');
  await fill('input[placeholder="1"]', 0, '1');
  await fill('input[placeholder="如：日用品 / 文件"]', 0, '日用品');
}

async function createBag(page, dest) {
  await page.goto(BASE + '/bags', 'document.querySelector("input[placeholder*=\\"目的分拨\\"]")');
  await page.setValue('input[placeholder*="目的分拨"]', dest);
  await page.clickText('button', '建袋');
  await sleep(800);
  // 读取最新袋号（从 API 找 dest_node 匹配的 OPEN 袋）
  const r = await apiGet('bags?pageSize=100');
  const list = (r.data && r.data.items) || [];
  const bag = list.find((b) => b.dest_node === dest);
  if (!bag) throw new Error('createBag: bag not found for ' + dest);
  return bag.bag_no;
}

async function bagScan(page, bagNo, type, time, node, action) {
  await page.goto(BASE + '/bags/' + bagNo, 'document.querySelector(".card h2")');
  await sleep(300);
  const sel = '.form-col select';
  const exists = await page.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
  if (!exists) throw new Error('bagScan: no scan select (no legal action)');
  await page.setSelect(sel, type);
  await page.setValue('.form-col input[type="datetime-local"]', time);
  await page.setValue('input[placeholder="所在网点"]', node);
  await page.setValue('input[placeholder="操作说明"]', action);
  await page.clickText('button', '提交扫描');
  await sleep(900);
}

(async () => {
  const page = await Page.open();

  // ================= T1 新建订单 =================
  let orderNo = null;
  let shotA = null;
  try {
    await page.goto(BASE + '/orders/new', 'document.querySelector("form.form-grid")');
    await fillOrderForm(page);
    await page.click('form.form-grid button[type=submit]');
    await page.waitFor('location.pathname.startsWith("/orders/ET")');
    await sleep(800);
    const info = await page.eval(`(() => ({ path: location.pathname, badge: (document.querySelector('.badge')||{}).innerText || '', title: (document.querySelector('.order-no')||{}).innerText || '', body: document.body.innerText }))()`);
    orderNo = info.path.split('/').pop();
    shotA = await page.screenshot('t01-2-created.png');
    rec('T1-2', info.path.startsWith('/orders/ET') ? 'pass' : 'fail', `合法表单提交 → 跳转详情页 ${info.path}（页面无独立成功提示 toast，以跳转为成功反馈）`, shotA);
    rec('T1-3', info.path === '/orders/' + orderNo ? 'pass' : 'fail', `提交后跳转订单详情：${info.path}`, shotA);
    rec('T1-4', /^ET\d{14}$/.test(orderNo) ? 'pass' : 'fail', `订单号 ${orderNo} 符合 ET+yyyyMMdd+6位`, shotA);
    rec('T1-5', info.badge.includes('已创建') ? 'pass' : 'fail', `详情页状态徽标=${info.badge.trim()}`, shotA);
  } catch (e) { rec('T1', 'blocked', String(e).slice(0, 300)); }

  // ================= T4-b 陈旧页面 =================
  try {
    await page.goto(BASE + '/orders/' + orderNo, 'document.querySelector(".append-form")');
    const before = await page.eval(`(() => ({ badge: (document.querySelector('.badge')||{}).innerText||'', opts: [...document.querySelectorAll('.append-form select option')].map(o=>o.value).filter(Boolean) }))()`);
    // 另一路径推进状态（API，属正常业务流程）
    const adv = await apiPost('orders/' + orderNo + '/tracking', { time: ORDER_A_TIME1, node: '测试网点A', action: '测试推进', status: 'PICKED_UP' });
    await sleep(800);
    await page.setValue('.append-form input[type="datetime-local"]', '2026-12-15T10:05');
    await page.setValue('.append-form input[placeholder="如：武汉中转场"]', '测试网点B');
    await page.setValue('.append-form textarea', '陈旧页面测试提交');
    await page.setSelect('.append-form select', 'PICKED_UP');
    const shot = await page.screenshot('t04b-before-submit.png');
    await page.click('.append-submit');
    await page.waitFor('document.querySelector(".form-error")');
    await sleep(400);
    const err = await page.eval(`(document.querySelector('.form-error')||{}).innerText || ''`);
    const shot2 = await page.screenshot('t04b-error.png');
    rec('T4-b-1', before.opts.includes('PICKED_UP') ? 'pass' : 'fail', `陈旧页面仍可选 PICKED_UP 并提交（初始徽标=${before.badge.trim()}，推进接口 HTTP ${adv.status}）`, shot);
    rec('T4-b-2', err.length > 0 ? 'pass' : 'fail', `提交后出现红字：${err.trim()}`, shot2);
    rec('T4-b-3', /状态流转非法/.test(err) && /PICKED_UP/.test(err) ? 'pass' : 'fail', `红字文案与后端 message 一致（状态流转非法：PICKED_UP → PICKED_UP）`, shot2);
  } catch (e) { rec('T4-b', 'blocked', String(e).slice(0, 300)); }

  // ================= T3 追加轨迹 =================
  try {
    await page.goto(BASE + '/orders/' + orderNo, 'document.querySelector(".append-form")');
    await sleep(500);
    const before = await page.eval(`({ items: document.querySelectorAll('.tl-item').length, badge: (document.querySelector('.badge')||{}).innerText||'' })`);
    await page.setValue('.append-form input[type="datetime-local"]', ORDER_A_TIME3);
    await page.setValue('.append-form input[placeholder="如：武汉中转场"]', '测试中转场');
    await page.setValue('.append-form textarea', '测试到达中转场');
    await page.setSelect('.append-form select', 'IN_TRANSIT');
    await page.click('.append-submit');
    await page.waitFor('document.querySelector(".alert--ok")');
    await sleep(500);
    const after = await page.eval(`(() => ({ items: [...document.querySelectorAll('.tl-item')].map(e=>e.innerText.replace(/\\s+/g,' ').trim()), badge: (document.querySelector('.badge')||{}).innerText||'', body: document.body.innerText }))()`);
    const shot = await page.screenshot('t03-appended.png');
    rec('T3-1', after.items.length === before.items + 1 ? 'pass' : 'fail', `时间线条目 ${before.items} → ${after.items}`, shot);
    rec('T3-2', after.badge.includes('中转运输') ? 'pass' : 'fail', `状态徽标=${after.badge.trim()}`, shot);
    rec('T3-3', after.body.includes('测试中转场') && after.body.includes('当前网点'), 'blocked', '占位（占位）'); // 将被下面覆盖
    results.pop();
    rec('T3-3', after.body.includes('当前网点 · 测试中转场') ? 'pass' : 'fail', `当前网点更新为 测试中转场`, shot);
    rec('T3-4', after.body.includes('轨迹已追加，时间线已更新') ? 'pass' : 'fail', '成功提示：轨迹已追加，时间线已更新', shot);
    const last = after.items[after.items.length - 1] || '';
    rec('T3-5', /10:30|2026-12-15/.test(last) && last.includes('测试中转场') && last.includes('测试到达中转场') ? 'pass' : 'fail', `新轨迹内容正确：${last.slice(0, 80)}`, shot);
  } catch (e) { rec('T3', 'blocked', String(e).slice(0, 300)); }

  // ================= T5 时序倒挂 =================
  try {
    // 当前页在详情（IN_TRANSIT，最后轨迹时间 10:30）
    const minInfo = await page.eval(`(() => { const el=document.querySelector('.append-form input[type="datetime-local"]'); return { min: el ? el.getAttribute('min') : null, hint: document.body.innerText.includes('不早于最后一条轨迹时间') }; })()`);
    await page.setValue('.append-form input[type="datetime-local"]', ORDER_A_TIME5);
    await page.setValue('.append-form input[placeholder="如：武汉中转场"]', '测试网点C');
    await page.setValue('.append-form textarea', '时间倒挂测试');
    await page.setSelect('.append-form select', 'OUT_FOR_DELIVERY');
    await page.click('.append-submit');
    await page.waitFor('document.querySelector(".form-error")');
    await sleep(400);
    const err = await page.eval(`(document.querySelector('.form-error')||{}).innerText||''`);
    const items = await page.eval('document.querySelectorAll(".tl-item").length');
    const shot = await page.screenshot('t05-time-early.png');
    rec('T5-1', !!minInfo.min && minInfo.hint ? 'pass' : 'fail', `时间控件 min=${minInfo.min}，提示文案存在=${minInfo.hint}`, shot);
    rec('T5-2', /时间早于最后一条/.test(err) ? 'pass' : 'fail', `提交早于最后轨迹的时间 → 红字：${err.trim()}`, shot);
    rec('T5-3', items === 2 ? 'pass' : 'fail', `失败后时间线条目仍为 ${items}（未变化）`, shot);
  } catch (e) { rec('T5', 'blocked', String(e).slice(0, 300)); }

  // ================= T11 建袋装件封袋 =================
  let bagSeq = null;
  try {
    const bno = await createBag(page, '测试长沙分拨');
    bagSeq = bno;
    await page.goto(BASE + '/bags/' + bno, 'document.querySelector(".card h2")');
    await sleep(400);
    const info = await page.eval(`({ badge: (document.querySelector('.badge')||{}).innerText||'', text: document.body.innerText })`);
    const shot = await page.screenshot('t11-bag-created.png');
    rec('T11-1', /^BG\d{12}$/.test(bno) && info.badge.includes('装件中') ? 'pass' : 'fail', `建袋成功：${bno}，状态=${info.badge.trim()}`, shot);
    for (const no of ['ET20261117000001', 'ET20261117000003', 'ET20261116000004']) {
      await page.setValue('input[placeholder="订单编号 ET..."]', no);
      await page.clickText('button', '装件');
      await sleep(700);
    }
    await sleep(300);
    const after = await page.eval(`({ count: document.querySelectorAll('.order-list li').length, items: [...document.querySelectorAll('.order-list li')].map(e=>e.innerText.trim()) })`);
    const shot2 = await page.screenshot('t11-bag-3items.png');
    rec('T11-2', after.count === 3 ? 'pass' : 'fail', `装 3 件后件数显示=${after.count}（${after.items.map(s=>s.slice(0,20)).join(', ')}）`, shot2);
    await page.goto(BASE + '/orders/ET20261117000003', 'document.querySelector(".bag-tag")');
    await sleep(300);
    const tag = await page.eval(`(document.querySelector('.bag-tag')||{}).innerText||''`);
    const shot3 = await page.screenshot('t11-item-bagtag.png');
    rec('T11-3', tag.includes(bno) ? 'pass' : 'fail', `件详情页袋号显示：${tag.trim()}`, shot3);
    await bagScan(page, bno, 'SEAL', '2026-12-15T13:00:00', '测试分拨', '测试封袋');
    await sleep(500);
    const sealed = await page.eval(`({ badge: (document.querySelector('.badge')||{}).innerText||'', disabled: !!document.querySelector('input[placeholder="订单编号 ET..."]')?.disabled, body: document.body.innerText })`);
    const shot4 = await page.screenshot('t11-sealed.png');
    rec('T11-4', sealed.badge.includes('已封袋') ? 'pass' : 'fail', `封袋后状态徽标=${sealed.badge.trim()}`, shot4);
    rec('T11-5', sealed.disabled ? 'pass' : 'fail', '封袋后装件输入框禁用', shot4);
  } catch (e) { rec('T11', 'blocked', String(e).slice(0, 300)); }

  // ================= T12 / T17 / T15（BG202611170001） =================
  let pageS = null;
  try {
    pageS = await Page.open();
    await pageS.goto(BASE + '/bags/BG202611170001', 'document.querySelector(".form-col select")');
    await sleep(400);
    const opts = await pageS.eval(`[...document.querySelectorAll('.form-col select option')].map(o=>o.value)`);
    rec('T12-0', opts.includes('ARRIVE') ? 'pass' : 'fail', `初始（干线在途）合法扫描类型=${opts.join(',')}`, null);

    // T12: 页面扫描 ARRIVE
    await bagScan(page, 'BG202611170001', 'ARRIVE', '2026-12-15T14:00:00', '武汉中转场', '测试到港');
    await sleep(600);
    const scanInfo = await page.eval(`({ notice: (document.querySelector('.notice')||{}).innerText||'', badge: (document.querySelector('.badge')||{}).innerText||'', items: document.querySelectorAll('.tl-item').length, body: document.body.innerText })`);
    const shot12 = await page.screenshot('t12-arrive-scan.png');
    rec('T12-1', scanInfo.badge.includes('已到港') || /扫描成功/.test(scanInfo.notice) ? 'pass' : 'fail', `扫描提交成功，状态=${scanInfo.badge.trim()}`, shot12);
    rec('T12-2', /已同步\s*2\s*件/.test(scanInfo.notice) ? 'pass' : 'fail', `提示文案：${scanInfo.notice.trim()}`, shot12);
    rec('T12-4', scanInfo.items === 3 ? 'pass' : 'fail', `袋扫描时间线条目=${scanInfo.items}（原 2 → 3）`, shot12);

    await page.goto(BASE + '/orders/ET20261117000002', 'document.querySelectorAll(".tl-item").length>0');
    await sleep(500);
    const itemInfo = await page.eval(`({ items: [...document.querySelectorAll('.tl-item')].map(e=>e.innerText.replace(/\\s+/g,' ').trim()), badge: (document.querySelector('.badge')||{}).innerText||'' })`);
    const shot12b = await page.screenshot('t12-item-track.png');
    rec('T12-3', itemInfo.items.length >= 2 && itemInfo.items.some(t => t.includes('[袋BG202611170001]') && t.includes('测试到港')) ? 'pass' : 'fail', `件详情页出现带前缀轨迹；条目数=${itemInfo.items.length}`, shot12b);
    rec('T12-3b', itemInfo.badge.includes('已揽收') ? 'pass' : 'fail', `袋扫后件状态徽标保持=${itemInfo.badge.trim()}`, shot12b);

    // T17: 用陈旧页面重发同一扫描
    await pageS.setSelect('.form-col select', 'ARRIVE');
    await pageS.setValue('.form-col input[type="datetime-local"]', '2026-12-15T14:00:00');
    await pageS.setValue('input[placeholder="所在网点"]', '武汉中转场');
    await pageS.setValue('input[placeholder="操作说明"]', '测试到港');
    await pageS.clickText('button', '提交扫描');
    await sleep(1000);
    const s17 = await pageS.eval(`({ notice: (document.querySelector('.notice')||{}).innerText||'', error: (document.querySelector('.error-text')||{}).innerText||'' })`);
    const ordered = await apiGet('orders/ET20261117000002');
    const bagNow = await apiGet('bags/BG202611170001');
    const shot17 = await pageS.screenshot('t17-idempotent.png');
    rec('T17-1', !s17.error && s17.notice.length > 0 ? 'pass' : 'fail', `重复提交无报错，提示：${s17.notice.trim() || '(无)'}`, shot17);
    rec('T17-2', ordered.data.tracking.length === 2 ? 'pass' : 'fail', `件轨迹条数保持=${ordered.data.tracking.length}`, shot17);
    rec('T17-3', bagNow.data.scans.length === 3 ? 'pass' : 'fail', `袋 scans 条数保持=${bagNow.data.scans.length}`, shot17);

    // T15: OPEN 拆袋
    await bagScan(page, 'BG202611170001', 'OPEN', '2026-12-15T15:00:00', '武汉中转场', '测试拆袋');
    await sleep(700);
    const openInfo = await page.eval(`({ badge: (document.querySelector('.badge')||{}).innerText||'', items: [...document.querySelectorAll('.order-list li')].map(e=>e.innerText.replace(/\\s+/g,' ').trim()), body: document.body.innerText })`);
    const shot15 = await page.screenshot('t15-opened.png');
    rec('T15-1', openInfo.badge.includes('已拆袋') ? 'pass' : 'fail', `拆袋后状态徽标=${openInfo.badge.trim()}`, shot15);
    rec('T15-2', openInfo.items.length === 2 && openInfo.items.every(s => s.includes('已解籍')) ? 'pass' : 'fail', `件清单保留且显示已解籍（${openInfo.items.length} 项）`, shot15);
    await page.goto(BASE + '/orders/ET20261117000002', 'document.querySelectorAll(".tl-item").length>0');
    await sleep(500);
    const i15 = await page.eval(`({ items: document.querySelectorAll('.tl-item').length, bagTag: !!document.querySelector('.bag-tag'), body: document.body.innerText })`);
    const shot15b = await page.screenshot('t15-item-after.png');
    rec('T15-3', !i15.bagTag ? 'pass' : 'fail', '件详情页袋号已消失', shot15b);
    rec('T15-4', i15.items === 3 ? 'pass' : 'fail', `件轨迹条目=${i15.items}（2 → 3）`, shot15b);
  } catch (e) { rec('T12/T15/T17', 'blocked', String(e).slice(0, 300)); }

  // ================= T13 袋状态机拒绝 =================
  try {
    await page.goto(BASE + '/bags/BG202611160002', 'document.querySelector(".card h2")');
    await sleep(500);
    const broken = await page.eval(`({ text: document.body.innerText, selects: document.querySelectorAll('.form-col select').length })`);
    const shot13 = await page.screenshot('t13-broken-no-action.png');
    rec('T13-1', broken.text.includes('无合法扫描动作') && broken.selects === 0 ? 'pass' : 'fail', `BROKEN 袋页面：无合法动作，扫描下拉不存在（文本提示=${broken.text.includes('无合法扫描动作')}）`, shot13);

    const bagE = await createBag(page, '测试违规袋');
    await page.goto(BASE + '/bags/' + bagE, 'document.querySelector("input[placeholder=\\"订单编号 ET...\\"]")');
    await sleep(300);
    const sealedE = await apiPost('bags/' + bagE + '/scan', { time: '2026-12-15T16:00:00+08:00', node: '测试分拨', action: '测试封袋E', type: 'SEAL' });
    // 陈旧页面（还是 OPEN 状态）尝试装件
    await page.setValue('input[placeholder="订单编号 ET..."]', 'ET20261115000005');
    await page.clickText('button', '装件');
    await page.waitFor('document.querySelector(".error-text")');
    await sleep(300);
    const eInfo = await page.eval(`({ error: (document.querySelector('.error-text')||{}).innerText||'', count: document.querySelectorAll('.order-list li:not(.muted)').length })`);
    const bagEafter = await apiGet('bags/' + bagE);
    const shot13b = await page.screenshot('t13-40902.png');
    rec('T13-2', /40902|袋状态流转非法/.test(eInfo.error) ? 'pass' : 'fail', `陈旧页面装件被拒，红字：${eInfo.error.trim()}（API 封袋 HTTP ${sealedE.status}）`, shot13b);
    rec('T13-3', eInfo.count === 0 && (bagEafter.data.order_nos || []).length === 0 ? 'pass' : 'fail', '拒绝后件清单未变（页面 0 项、接口 0 项）', shot13b);

    // ================= T14 装件互斥 =================
    const bagF = await createBag(page, '测试互斥袋');
    await page.goto(BASE + '/bags/' + bagF, 'document.querySelector("input[placeholder=\\"订单编号 ET...\\"]")');
    await sleep(300);
    await page.setValue('input[placeholder="订单编号 ET..."]', 'ET20261117000002');
    await page.clickText('button', '装件');
    await page.waitFor('document.querySelector(".error-text")');
    await sleep(300);
    const fInfo = await page.eval(`({ error: (document.querySelector('.error-text')||{}).innerText||'', count: document.querySelectorAll('.order-list li:not(.muted)').length })`);
    const shot14 = await page.screenshot('t14-40903.png');
    rec('T14-1', /40903|已在袋|已在其他袋/.test(fInfo.error) ? 'pass' : 'fail', `互斥装件被拒，红字：${fInfo.error.trim()}`, shot14);
    rec('T14-2', fInfo.count === 0 ? 'pass' : 'fail', '件清单未变化（仍 0 项）', shot14);
  } catch (e) { rec('T13/T14', 'blocked', String(e).slice(0, 300)); }

  // ================= T16 影响面 =================
  try {
    await page.goto(BASE + '/bags/BG202611160002', 'document.body.innerText.includes("受影响件数") || document.querySelector("button")');
    await sleep(800);
    let impactText = await page.eval('document.body.innerText');
    if (!impactText.includes('受影响件数')) {
      await page.eval(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='刷新'); if(b) b.click(); })()`);
      await sleep(800);
    }
    const info = await page.eval(`(() => ({
      body: document.body.innerText,
      rows: [...document.querySelectorAll('table tbody tr')].map(r => r.innerText.replace(/\\s+/g,' ').trim()),
      count: (document.querySelector('b') || {}).innerText || ''
    }))()`);
    const shot16 = await page.screenshot('t16-impact.png');
    rec('T16-1', info.body.includes('受影响件数') && info.body.includes('2') ? 'pass' : 'fail', `受影响件数显示：${info.body.match(/受影响件数[^｜]*/)?.[0]?.trim() || ''}`, shot16);
    rec('T16-2', info.body.includes('已揽收 2') ? 'pass' : 'fail', '状态分布：已揽收 2', shot16);
    rec('T16-3', info.rows.length === 2 && info.body.includes('收件人') && info.body.includes('电话') ? 'pass' : 'fail', `清单 ${info.rows.length} 行，含 5 列字段`, shot16);
    rec('T16-4', info.rows.length === 2 && info.rows.some(r => r.includes('ET20261117000007')) && info.rows.some(r => r.includes('ET20261117000008')) ? 'pass' : 'fail', `受影响清单与袋内件（0007/0008）一致`, shot16);
  } catch (e) { rec('T16', 'blocked', String(e).slice(0, 300)); }

  // ================= T2 后端 40001（一次必败请求） =================
  try {
    const beforeTotal = (await apiGet('orders?page=1&pageSize=1')).data.total;
    const badBody = {
      sender: { name: '测试寄件人', phone: '13800000001', address: '测试地址一号' },
      receiver: { name: '测试收件人', address: '测试地址二号' },
      package: { weight_kg: 1.5, quantity: 1, category: '日用品', remark: '' }
    };
    const res = await apiPost('orders', badBody);
    const afterTotal = (await apiGet('orders?page=1&pageSize=1')).data.total;
    fs.writeFileSync(path.join(OUT, 't2-backend-40001.json'), JSON.stringify({ request: badBody, status: res.status, response: res.json, ordersBefore: beforeTotal, ordersAfter: afterTotal }, null, 2));
    rec('T2-backend-40001', res.status === 400 && res.json.code === 40001 && afterTotal === beforeTotal ? 'pass' : 'fail', `缺 receiver.phone → HTTP ${res.status} code=${res.json.code} message=${JSON.stringify(res.json.message)}；订单数 ${beforeTotal}→${afterTotal}（未落库）`, null);
  } catch (e) { rec('T2-backend-40001', 'blocked', String(e).slice(0, 300)); }

  // ================= 汇总 =================
  const totals = {
    at: new Date().toISOString(),
    db: 'express_trace_ui_test',
    orders: (await apiGet('orders?page=1&pageSize=1')).data.total,
    bags: (await apiGet('bags?page=1&pageSize=1')).data.total,
    results
  };
  fs.writeFileSync(path.join(OUT, 'write-results.json'), JSON.stringify(totals, null, 2));
  console.log('\nSUMMARY', JSON.stringify({ pass: results.filter(r => r.status === 'pass').length, fail: results.filter(r => r.status === 'fail').length, blocked: results.filter(r => r.status === 'blocked').length }));
  process.exit(0);
})().catch((e) => {
  console.error('FATAL', e);
  try { fs.writeFileSync(path.join(OUT, 'run-fatal.txt'), String((e && e.stack) || e)); } catch (_) {}
  process.exit(1);
});
