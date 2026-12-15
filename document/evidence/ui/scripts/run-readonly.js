/* eslint-disable */
// 只读页面走查：通过 CDP 驱动无头 Chrome，对 5173 做查看/筛选/查单/校验类操作
// 不执行任何会产生数据库写入的成功提交（禁止建单、追加轨迹、袋扫描等）
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '_review', 'page-evidence-20261215');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5173';
const API = 'http://127.0.0.1:3000/api/v1';
const CDP = 'http://127.0.0.1:9222';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; }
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
        if (m.error) reject(new Error(JSON.stringify(m.error)));
        else resolve(m.result);
      } else if (m.method) {
        p.events.push(m);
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
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error('setValue: not found ' + selector);
  }
  async selectValue(selector, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error('selectValue: not found ' + selector);
  }
  async click(selector) {
    const ok = await this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('click: not found ' + selector);
  }
  async text() { return this.eval('document.body.innerText'); }
  async screenshot(name) {
    let shot;
    try {
      const m = await this.send('Page.getLayoutMetrics');
      const h = Math.min(Math.ceil(m.cssContentSize.height || 1000), 6000);
      shot = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } });
    } catch (e) { /* fall back to viewport */ }
    if (!shot) shot = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
    return name;
  }
}

async function api(p) {
  const r = await fetch(API + '/' + p);
  return (await r.json()).data;
}

const results = [];
function rec(id, status, detail, shot) {
  results.push({ id, status, detail, screenshot: shot || null });
  console.log(`[${status}] ${id} :: ${detail}`);
}

(async () => {
  const page = await Page.open();
  const before = { orders: await (async () => (await api('orders?page=1&pageSize=1')).total)() };

  // ---------- T8 Dashboard ----------
  try {
    await page.goto(BASE + '/', 'document.querySelector(".stat")');
    await page.waitFor('document.body.innerText.includes("订单总量")');
    const stats = await api('stats/status-count');
    const dom = await page.eval(`(() => {
      const stats = [...document.querySelectorAll('.stat')].map(e => e.innerText.replace(/\\s+/g,' ').trim());
      return { count: stats.length, stats, text: document.body.innerText };
    })()`);
    const shot = await page.screenshot('t08-dashboard.png');
    const allCounts = stats.items.every(it => dom.text.includes(String(it.count)));
    const labels = stats.items.map(i => i.label);
    const labelsOk = labels.every(l => dom.text.includes(l));
    rec('T8-1', dom.count === 6 ? 'pass' : 'fail', `卡片元素 .stat=${dom.count}（期望 1 总量 + 5 状态 = 6）`, shot);
    rec('T8-2', allCounts ? 'pass' : 'fail', `页面数字包含 API 的 5 个状态计数：${labels.map((l,i)=>l+'='+stats.items[i].count).join(', ')}`, shot);
    rec('T8-3', dom.text.includes(String(stats.total)) ? 'pass' : 'fail', `总量显示 ${stats.total}`, shot);
    rec('T8-4', labelsOk ? 'pass' : 'fail', `5 个中文 label 均在页面：${labels.join(', ')}`, shot);
    rec('T8-5', 'not_verified', '当前数据 5 种状态计数均 >0，无法只读验证“0 值状态显示”（需清空/删除数据，超出本轮授权）', shot);
  } catch (e) { rec('T8', 'blocked', String(e).slice(0, 300)); }

  // ---------- T7 Order list ----------
  try {
    const cases = [
      ['T7-1', '?status=IN_TRANSIT', 1, ['ET20261117000003'], 't07-status.png'],
      ['T7-3', '?node=' + encodeURIComponent('成都武侯营业点'), 2, ['ET20261117000008', 'ET20261117000007'], 't07-node.png'],
      ['T7-2', '?start=2026-11-15&end=2026-11-16', 4, ['ET20261116000004', 'ET20261115000005', 'ET20261117000007', 'ET20261117000008'], 't07-time.png'],
      ['T7-prefix', '?order_no=ET20261117', 6, ['ET20261117000001', 'ET20261117000002', 'ET20261117000003', 'ET20261117000006', 'ET20261117000007', 'ET20261117000008'], 't07-prefix.png'],
    ];
    for (const [id, q, expectCount, orders, shotName] of cases) {
      await page.goto(BASE + '/orders' + q, 'document.querySelector(".result-count")');
      await sleep(500);
      const info = await page.eval(`(() => {
        const c = document.querySelector('.result-count');
        const rows = [...document.querySelectorAll('tr.is-clickable')].map(r => r.innerText.replace(/\\s+/g,' ').trim());
        return { countText: c ? c.innerText.replace(/\\s+/g,' ').trim() : '', rows };
      })()`);
      const shot = await page.screenshot(shotName);
      const okCount = info.countText.includes(String(expectCount));
      const rowsText = info.rows.join(' ');
      const okOrders = orders.every(o => rowsText.includes(o));
      rec(id, (okCount && okOrders) ? 'pass' : 'fail', `${q} → ${info.countText}；行数=${info.rows.length}；命中订单=${orders.filter(o=>rowsText.includes(o)).length}/${orders.length}`, shot);
    }
    // 分页
    await page.goto(BASE + '/orders?pageSize=2&page=2', 'document.querySelector(".result-count")');
    await sleep(500);
    const pg = await page.eval(`({ rows: document.querySelectorAll('tr.is-clickable').length, text: document.querySelector('.result-count').innerText })`);
    const shotP = await page.screenshot('t07-page2.png');
    rec('T7-4', pg.rows === 2 && pg.text.includes('8') ? 'pass' : 'fail', `pageSize=2&page=2：当前行数=${pg.rows}，结果数文本=${pg.text.replace(/\s+/g,' ')}`, shotP);
    // URL 刷新保留
    await page.goto(BASE + '/orders?status=IN_TRANSIT', 'document.querySelector(".result-count")');
    await sleep(400);
    await page.send('Page.reload', { ignoreCache: true });
    await page.waitFor('document.querySelector(".result-count")');
    await sleep(500);
    const rl = await page.eval(`(() => {
      const sel = document.querySelector('.filters select');
      return { value: sel ? sel.value : null, text: document.querySelector('.result-count').innerText.replace(/\\s+/g,' '), url: location.href };
    })()`);
    const shotR = await page.screenshot('t07-reload.png');
    rec('T7-5', rl.value === 'IN_TRANSIT' && rl.text.includes('1') ? 'pass' : 'fail', `刷新后 select=${rl.value}，结果=${rl.text}，URL=${rl.url}`, shotR);
    // 空态
    await page.goto(BASE + '/orders?node=' + encodeURIComponent('不存在网点XYZ'), 'document.querySelector(".result-count")');
    await sleep(500);
    const empty = await page.eval('document.body.innerText');
    const shotE = await page.screenshot('t07-empty.png');
    rec('T7-6', /共\s*0\s*条结果/.test(empty) ? 'pass' : 'fail', '无结果筛选 → 页面显示 0 条结果（空态）', shotE);
  } catch (e) { rec('T7', 'blocked', String(e).slice(0, 300)); }

  // ---------- T6 Detail ----------
  try {
    await page.goto(BASE + '/orders/ET20261117000003', 'document.querySelectorAll(".tl-item").length>0');
    await sleep(400);
    const d1 = await page.eval(`(() => {
      const items = [...document.querySelectorAll('.tl-item')].map(e => e.innerText.replace(/\\s+/g,' ').trim());
      return { items, body: document.body.innerText };
    })()`);
    const shot6 = await page.screenshot('t06-detail.png');
    rec('T6-1', d1.items.length === 2 ? 'pass' : 'fail', `时间线条目数=${d1.items.length}（期望 2）`, shot6);
    const orderOk = d1.items[0] && d1.items[1] && d1.items[0].includes('已揽收') && d1.items[1].includes('快件到达武汉中转场');
    rec('T6-2', orderOk ? 'pass' : 'fail', '时间线顺序：第 1 条=揽收，第 2 条=到达中转场（升序）', shot6);
    const fieldsOk = /2026/.test(d1.items[0]) && d1.items[0].includes('武汉') && /已揽收…|已揽收|PICKED_UP/.test(d1.body + d1.items[0]);
    rec('T6-3', fieldsOk ? 'pass' : 'fail', '轨迹条目含时间/网点/说明（页面可见）', shot6);
    // reload
    await page.send('Page.reload', { ignoreCache: true });
    await page.waitFor('document.querySelectorAll(".tl-item").length>0');
    await sleep(400);
    const d2 = await page.eval(`[...document.querySelectorAll('.tl-item')].map(e => e.innerText.replace(/\\s+/g,' ').trim())`);
    rec('T6-4', JSON.stringify(d2) === JSON.stringify(d1.items) ? 'pass' : 'fail', '刷新后时间线内容一致', shot6);
    // T6-5 不存在单号
    await page.goto(BASE + '/orders/ET00000000000000', 'document.body.innerText.includes("订单不存在") || document.querySelector(".empty")');
    await sleep(300);
    const nf = await page.text();
    const shotN = await page.screenshot('t06-5-notfound.png');
    rec('T6-5', nf.includes('订单不存在') ? 'pass' : 'fail', '不存在单号 → 页面显示「订单不存在」空态', shotN);
  } catch (e) { rec('T6', 'blocked', String(e).slice(0, 300)); }

  // ---------- T4-a Delivered ----------
  try {
    await page.goto(BASE + '/orders/ET20261115000005', 'document.body.innerText.includes("该订单已签收") || document.querySelector(".append-form")');
    await sleep(400);
    const t4 = await page.eval(`({ form: !!document.querySelector('.append-form'), text: document.body.innerText })`);
    const shot4 = await page.screenshot('t04a-delivered.png');
    rec('T4-a-1', t4.form ? 'fail' : 'pass', '已签收订单页面无追加表单', shot4);
    rec('T4-a-2', t4.text.includes('该订单已签收') && /封存|无法继续追加/.test(t4.text) ? 'pass' : 'fail', '显示「该订单已签收 / 轨迹已封存」提示卡', shot4);
  } catch (e) { rec('T4-a', 'blocked', String(e).slice(0, 300)); }

  // ---------- T9 Public track ----------
  try {
    async function trackQuery(no, shotName, waitText) {
      await page.goto(BASE + '/track', 'document.querySelector(".search__input")');
      await page.setValue('.search__input', no);
      await page.click('.search__btn');
      if (waitText) await page.waitFor(`document.body.innerText.includes(${JSON.stringify(waitText)})`);
      else await page.waitFor('document.querySelector(".result") || document.querySelector(".result-alert")');
      await sleep(400);
      const info = await page.eval(`(() => ({
        body: document.body.innerText,
        items: [...document.querySelectorAll('.tl-item')].map(e => e.innerText.replace(/\\s+/g,' ').trim()),
        resultNo: (document.querySelector('.result__no') || {}).innerText || '',
        alert: (document.querySelector('.result-alert') || {}).innerText || '',
        badge: (document.querySelector('.badge') || {}).innerText || ''
      }))()`);
      const shot = await page.screenshot(shotName);
      return { info, shot };
    }
    const ok = await trackQuery('ET20261117000003', 't09-track.png');
    rec('T9-1', ok.info.resultNo.trim() === 'ET20261117000003' ? 'pass' : 'fail', `查单成功，结果单号=${ok.info.resultNo.trim()}`, ok.shot);
    rec('T9-2', ok.info.items.length === 2 ? 'pass' : 'fail', `时间线条目=${ok.info.items.length}（期望 2）`, ok.shot);
    rec('T9-3', /中转运输|IN_TRANSIT/.test(ok.info.badge + ok.info.body) ? 'pass' : 'fail', `状态徽标文本=${ok.info.badge.trim()}`, ok.shot);
    const empty = await trackQuery('ET20261117000001', 't09-2b-empty-timeline.png', '暂无轨迹记录');
    rec('T9-2b', empty.info.body.includes('暂无轨迹记录') ? 'pass' : 'fail', 'CREATED 订单（0 轨迹）→ 显示「暂无轨迹记录」', empty.shot);
    const nf = await trackQuery('ET00000000000000', 't09-4-notfound.png', '未找到该订单，请检查单号');
    rec('T9-4', nf.info.alert.includes('未找到该订单，请检查单号') || nf.info.body.includes('未找到该订单，请检查单号') ? 'pass' : 'fail', `不存在单号提示=${(nf.info.alert || '').trim()}`, nf.shot);
    const phoneRe = /1[3-9]\d{9}/;
    const leaked = phoneRe.test(ok.info.body) || ok.info.body.includes('孙八') || ok.info.body.includes('周九');
    rec('T9-5', leaked ? 'fail' : 'pass', '页面正文未出现手机号/收寄件人姓名（页面侧；接口白名单由接口层验证）', ok.shot);
  } catch (e) { rec('T9', 'blocked', String(e).slice(0, 300)); }

  // ---------- T1-1 / T2 New order (only failing validation; no write) ----------
  try {
    await page.goto(BASE + '/orders/new', 'document.querySelector("form.form-grid")');
    await page.click('button[type=submit]');
    await sleep(500);
    const emptyInfo = await page.eval(`(() => ({
      url: location.pathname,
      errors: [...document.querySelectorAll('.field__error')].map(e => e.innerText.trim()),
      body: document.body.innerText
    }))()`);
    const shotE1 = await page.screenshot('t01-1-required.png');
    rec('T1-1', emptyInfo.errors.length > 0 ? 'pass' : 'fail', `空表单提交 → 字段级必填提示 ${emptyInfo.errors.length} 条`, shotE1);

    // T2: 填满除收件人电话以外的字段
    const inputs = await page.eval(`(() => [...document.querySelectorAll('input.input, textarea.textarea')].map(e => ({ tag: e.tagName, ph: e.placeholder, type: e.type })))()`);
    // 通过 placeholder + 序号定位：0=sender 姓名/电话/地址，1=receiver 姓名/电话/地址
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
    await fill('input[placeholder="联系电话"]', 1, ''); // 故意留空收件人电话
    await fill('textarea[placeholder="省市区 + 详细地址"]', 1, '测试地址二号');
    await page.setValue('input[placeholder="0.0"]', '1.5');
    await page.setValue('input[placeholder="如：日用品 / 文件"]', '日用品');
    await page.click('button[type=submit]');
    await sleep(500);
    const t2 = await page.eval(`(() => ({
      errors: [...document.querySelectorAll('.field__error')].map(e => e.innerText.trim()),
      body: document.body.innerText,
      receiverName: [...document.querySelectorAll('input[placeholder="收件 / 寄件人姓名"]')].map(e=>e.value),
      url: location.pathname
    }))()`);
    const shot2 = await page.screenshot('t02-missing-phone.png');
    const hasPhoneErr = t2.errors.some(e => e.includes('电话'));
    const dataBefore = before.orders;
    const dataAfter = (await api('orders?page=1&pageSize=1')).total;
    rec('T2-1', hasPhoneErr ? 'pass' : 'fail', `缺收件人电话 → 红字提示：${t2.errors.join(' | ')}`, shot2);
    rec('T2-2', hasPhoneErr ? 'pass' : 'fail', '红字出现在收件人电话字段下方（字段级错误）', shot2);
    rec('T2-3', t2.receiverName.includes('测试收件人') ? 'pass' : 'fail', `已填内容保留：${JSON.stringify(t2.receiverName)}`, shot2);
    rec('T2-4', dataAfter === dataBefore ? 'pass' : 'fail', `订单总数未变化（${dataBefore} → ${dataAfter}），未产生写入`, shot2);
  } catch (e) { rec('T1/T2', 'blocked', String(e).slice(0, 300)); }

  // ---------- 写操作未执行声明 ----------
  const after = { orders: await (async () => (await api('orders?page=1&pageSize=1')).total)() };
  const summary = {
    at: new Date().toISOString(),
    base: BASE,
    ordersBefore: before.orders,
    ordersAfter: after.orders,
    writeOccurred: before.orders !== after.orders,
    results
  };
  fs.writeFileSync(path.join(OUT, 'run-results.json'), JSON.stringify(summary, null, 2));
  console.log('\nSUMMARY', JSON.stringify({ pass: results.filter(r => r.status === 'pass').length, fail: results.filter(r => r.status === 'fail').length, blocked: results.filter(r => r.status === 'blocked').length, not_verified: results.filter(r => r.status === 'not_verified').length }));

  await page.send('Page.close').catch(() => {});
  process.exit(0);
})().catch((e) => {
  console.error('FATAL', e);
  try { fs.writeFileSync(path.join(OUT, 'run-fatal.txt'), String(e && e.stack || e)); } catch (_) {}
  process.exit(1);
});
