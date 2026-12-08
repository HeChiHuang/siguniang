/**
 * 旅行攻略 PWA
 * 数据驱动：data/trip.json 描述一次旅行（行程、预算、链接、笔记来源）。
 * 无构建、无依赖，直接静态托管即可。
 */

const DATA_URL = 'data/trip.json';
const LS_ASSIGN = 'travel.assignments.';
const LS_CHECK = 'travel.checked.';
const LS_CUSTOM = 'travel.customData';

const state = {
  data: null,
  tab: 'guide',
  filter: '全部',
  assignments: {},
  checked: {},
  installPrompt: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function tripKey() {
  return state.data?.trip?.id || 'default';
}

function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存储满或隐私模式，忽略 */
  }
}

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ */
/* 数据加载                                                             */
/* ------------------------------------------------------------------ */

async function loadData(force = false) {
  const custom = force ? null : loadLocal(LS_CUSTOM, null);
  if (custom) {
    state.data = custom;
    return;
  }
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`数据加载失败：HTTP ${res.status}`);
  state.data = await res.json();
  localStorage.removeItem(LS_CUSTOM);
}

function notesById() {
  return new Map((state.data?.notes || []).map((n) => [n.id, n]));
}

/* ------------------------------------------------------------------ */
/* 渲染：攻略                                                           */
/* ------------------------------------------------------------------ */

function renderGuide() {
  const d = state.data;
  if (!d) return '';
  const notes = notesById();
  const trip = d.trip || {};
  const total = (d.budget || []).reduce((sum, b) => sum + (b.amount || 0), 0);
  const maxBudget = Math.max(1, ...(d.budget || []).map((b) => b.amount || 0));

  const stopsHtml = (d.days || [])
    .map(
      (day) => `
      <div class="day">
        <div class="day-head"><b>第 ${day.n} 天</b><span>${esc(day.title)}${day.date ? ' · ' + esc(day.date) : ''}</span></div>
        ${(day.stops || [])
          .map((stop, i, arr) => {
            const srcIds = stop.sources || (stop.source ? [stop.source] : []);
            const srcs = srcIds.map((id) => notes.get(id)).filter(Boolean);
            return `
            <div class="stop">
              <div class="rail"><span class="dot"></span>${i < arr.length - 1 ? '<span class="rail-line"></span>' : ''}</div>
              <div class="stop-body">
                <div class="stop-top"><span class="time">${esc(stop.time || '')}</span><span class="pill ${stop.tone || ''}">${esc(stop.kind || '行程')}</span></div>
                <div class="stop-title">${esc(stop.title)}</div>
                <div class="facts">${(stop.facts || [])
                  .map((f) => `<span class="fact ${f.ticket ? 'ticket' : ''}">${esc(f.text ?? f)}</span>`)
                  .join('')}</div>
                ${stop.note ? `<p class="note">${esc(stop.note)}</p>` : ''}
                ${
                  srcs.length
                    ? `<div class="srcs">${srcs
                        .map(
                          (src) =>
                            `<a class="src" href="${esc(src.url)}" data-note="${esc(src.id)}" target="_blank" rel="noopener">来源：${esc(src.title)} · ${esc(src.author)}</a>`
                        )
                        .join('')}</div>`
                    : ''
                }
              </div>
            </div>`;
          })
          .join('')}
      </div>`
    )
    .join('');

  const budgetHtml = (d.budget || [])
    .map(
      (b) => `
      <div class="bar-row">
        <span class="bar-label">${esc(b.label)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((b.amount / maxBudget) * 100)}%;background:${b.color || '#D9604A'}"></div></div>
        <span class="bar-val">¥${b.amount}</span>
      </div>`
    )
    .join('');

  const linksHtml = (d.links || [])
    .map((l) =>
      l.href
        ? `<a class="link-row" href="${esc(l.href)}" target="_blank" rel="noopener">
             <span class="link-ico">${l.icon || '🔗'}</span>
             <span class="link-main"><b>${esc(l.title)}</b><span>${esc(l.sub || '')}</span></span><span class="chev">›</span>
           </a>`
        : `<button class="link-row" data-copy="${esc(l.copy || l.title)}">
             <span class="link-ico">${l.icon || '📋'}</span>
             <span class="link-main"><b>${esc(l.title)}</b><span>${esc(l.sub || '点击复制')}</span></span><span class="chev">›</span>
           </button>`
    )
    .join('');

  const checklistHtml = (d.checklist || [])
    .map((text, i) => {
      const on = !!state.checked[i];
      return `<div class="check-row ${on ? 'done' : ''}"><input type="checkbox" id="ck-${i}" data-check="${i}" ${on ? 'checked' : ''}><label for="ck-${i}">${esc(text)}</label></div>`;
    })
    .join('');

  const tipsHtml = (d.tips || [])
    .map(
      (t) => `<div class="tip-row"><span class="tip-ico">${t.icon || '•'}</span><div><b>${esc(t.title)}</b><span>${esc(t.text)}</span></div></div>`
    )
    .join('');

  return `
    <div class="hero">
      <div class="eyebrow">${esc(trip.eyebrow || 'TRAVEL PLAN')}</div>
      <h1>${esc(trip.title || '旅行攻略')}</h1>
      <p>${esc(trip.subtitle || '')}</p>
      <div class="hero-stats">
        <div class="stat"><b>${esc(trip.days || (d.days || []).length)}天</b><span>行程</span></div>
        <div class="stat"><b>¥${esc(trip.budgetPerPerson || Math.round(total / (trip.people || 2)))}</b><span>人均预算</span></div>
        <div class="stat"><b>${esc(trip.noteCount || (d.notes || []).length)}篇</b><span>参考笔记</span></div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">行程 <small>点来源看原帖</small></div>
      ${stopsHtml}
    </div>

    ${tipsHtml ? `<div class="section"><div class="section-title">冬季提醒</div><div class="card tips">${tipsHtml}</div></div>` : ''}

    ${budgetHtml ? `<div class="section"><div class="section-title">预算 <small>${esc(trip.people || 2)} 人合计</small></div><div class="card budget">${budgetHtml}<div class="budget-total"><span>合计（${esc(trip.people || 2)} 人）</span><b>¥${total.toLocaleString()}</b></div></div></div>` : ''}

    ${linksHtml ? `<div class="section"><div class="section-title">出行 & 购票</div><div class="card">${linksHtml}</div></div>` : ''}

    ${checklistHtml ? `<div class="section"><div class="section-title">打卡清单 <small>出门时勾</small></div><div class="card" id="checklist">${checklistHtml}</div></div>` : ''}

    <div class="footnote">共 ${esc((d.notes || []).length)} 篇小红书笔记作为来源 · 门票与班次以官方当天为准</div>
  `;
}

/* ------------------------------------------------------------------ */
/* 渲染：地点库                                                         */
/* ------------------------------------------------------------------ */

function categories() {
  const set = new Set((state.data?.notes || []).map((n) => n.category).filter(Boolean));
  return ['全部', ...set];
}

function coverStyle(note) {
  if (note.cover) return `background-image:url('${esc(note.cover)}')`;
  const g = note.gradient || ['#4C6B7A', '#8AA39B'];
  return `background:linear-gradient(140deg,${g[0]},${g[1]})`;
}

function renderLibrary() {
  const list = (state.data?.notes || []).filter((n) => state.filter === '全部' || n.category === state.filter);
  return `
    <div class="chips" id="catChips">
      ${categories()
        .map((c) => `<button class="chip ${c === state.filter ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`)
        .join('')}
    </div>
    <div class="grid" id="noteGrid">
      ${list
        .map(
          (n) => `
        <div class="note-card" data-note="${esc(n.id)}">
          <div class="note-cover" style="${coverStyle(n)}">${n.cover ? '' : esc(n.emoji || '📌')}<span class="badge">${esc(n.category || '')}</span></div>
          <div class="note-body">
            <div class="note-title">${esc(n.title)}</div>
            <div class="note-meta"><span>${esc(n.author)}</span><span>♡ ${esc(n.likes ?? 0)}</span></div>
          </div>
        </div>`
        )
        .join('')}
    </div>
    <div class="footnote">${list.length} 篇 · 已过滤旅行团与广告号</div>
  `;
}

/* ------------------------------------------------------------------ */
/* 渲染：行程编辑                                                       */
/* ------------------------------------------------------------------ */

function assignedNotes(dayN) {
  const byId = notesById();
  return (state.assignments.order || [])
    .filter((id) => state.assignments.map?.[id] === dayN)
    .map((id) => byId.get(id))
    .filter(Boolean);
}

function unassignedNotes() {
  const map = state.assignments.map || {};
  return (state.data?.notes || []).filter((n) => !map[n.id]);
}

function renderPlan() {
  if (!state.data) return '';
  const days = state.data.days || [];
  const dayBoxes = days
    .map((day) => {
      const items = assignedNotes(day.n);
      return `
      <div class="card day-box">
        <h3>第 ${day.n} 天 <span>${esc(day.date || '')}</span></h3>
        ${
          items.length
            ? items
                .map(
                  (n, i) => `
            <div class="plan-item">
              <span class="idx">${i + 1}</span>
              <span class="grow">${esc(n.title)}</span>
              <span class="ops">
                <button data-move="up" data-id="${esc(n.id)}" title="上移">↑</button>
                <button data-move="down" data-id="${esc(n.id)}" title="下移">↓</button>
                <button data-remove="${esc(n.id)}" title="移出">×</button>
              </span>
            </div>`
                )
                .join('')
            : '<div class="plan-item unassigned"><span class="idx">＋</span><span class="grow muted">从下面「未安排」里加进来</span></div>'
        }
      </div>`;
    })
    .join('');

  const pool = unassignedNotes();
  return `
    ${dayBoxes}
    <div class="card day-box">
      <h3>未安排 <span>点 + 加入第 N 天</span></h3>
      ${
        pool.length
          ? pool
              .map(
                (n) => `
        <div class="plan-item unassigned">
          <span class="idx">＋</span>
          <span class="grow">${esc(n.title)}</span>
          ${[1, 2, 3]
            .filter((d) => d <= days.length)
            .map((d) => `<button class="pill" data-assign="${esc(n.id)}" data-day="${d}">第${d}天</button>`)
            .join('')}
        </div>`
              )
              .join('')
          : '<div class="plan-item unassigned"><span class="idx">✓</span><span class="grow muted">都排好了</span></div>'
      }
    </div>
    <div class="footnote">排序和分配保存在本机，重开也还在</div>
  `;
}

/* ------------------------------------------------------------------ */
/* 渲染：我的                                                           */
/* ------------------------------------------------------------------ */

function renderMe() {
  const d = state.data;
  const meta = d?.meta || {};
  return `
    <div class="card" style="padding:14px">
      <div style="font-size:13px;font-weight:700;margin-bottom:6px">当前数据包</div>
      <div class="muted" style="font-size:12px">${esc(d?.trip?.title || '')} · ${esc(meta.generatedAt || '')} · ${esc((d?.notes || []).length)} 篇来源</div>
    </div>
    <div class="section">
      <div class="card">
        <button class="link-row" id="btnExport">
          <span class="link-ico">📦</span>
          <span class="link-main"><b>导出攻略</b><span>生成单文件 HTML，图片和来源都在里面</span></span><span class="chev">›</span>
        </button>
        <label class="link-row" for="importFile" style="cursor:pointer">
          <span class="link-ico">🔄</span>
          <span class="link-main"><b>导入新的采集包</b><span>选择电脑端生成的 trip.json</span></span><span class="chev">›</span>
        </label>
        <input type="file" id="importFile" accept="application/json" hidden />
        <button class="link-row" id="btnResetData">
          <span class="link-ico">↩️</span>
          <span class="link-main"><b>恢复内置数据</b><span>丢掉导入的采集包，回到随应用打包的版本</span></span><span class="chev">›</span>
        </button>
        <button class="link-row" id="btnInstall">
          <span class="link-ico">📲</span>
          <span class="link-main"><b>安装到主屏</b><span id="installHint">像 App 一样打开，离线也能看</span></span><span class="chev">›</span>
        </button>
      </div>
    </div>
    <div class="section">
      <div class="card">
        <button class="link-row" id="btnAi">
          <span class="link-ico">🤖</span>
          <span class="link-main"><b>AI 润色攻略</b><span>未开启，需要 API Key</span></span><span class="chev">›</span>
        </button>
      </div>
    </div>
    <div class="footnote">数据只存在这台手机 · 清除浏览器数据前记得先导出</div>
  `;
}

/* ------------------------------------------------------------------ */
/* 主渲染                                                               */
/* ------------------------------------------------------------------ */

const TITLES = {
  guide: () => [state.data?.trip?.title || '旅行攻略', state.data?.trip?.subtitle || ''],
  library: () => ['地点库', `${(state.data?.notes || []).length} 篇笔记 · 已去广告`],
  plan: () => ['行程编排', '分配和排序保存在本机'],
  me: () => ['我的', '数据与导出'],
};

function render() {
  const screens = {
    guide: renderGuide,
    library: renderLibrary,
    plan: renderPlan,
    me: renderMe,
  };
  for (const [name, fn] of Object.entries(screens)) {
    const el = document.getElementById(`screen-${name}`);
    if (name === state.tab) el.innerHTML = fn();
  }
  const [title, sub] = TITLES[state.tab]();
  $('#pageTitle').textContent = title;
  $('#pageSub').textContent = sub;
  $('#main').scrollTop = 0;
}

function switchTab(name) {
  state.tab = name;
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === name));
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  render();
}

/* ------------------------------------------------------------------ */
/* 打开小红书                                                           */
/* ------------------------------------------------------------------ */

const IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

function appScheme(note) {
  return note?.appUrl || `xhsdiscover://item/${note.id}?type=normal`;
}

/**
 * 手机上优先用 xhsdiscover:// 唤起小红书 App；1.2 秒内没离开页面就回退网页。
 * 桌面端直接开网页（带 xsec_token，否则会被小红书拦）。
 */
function openNote(note) {
  if (!note) return;
  if (!IS_MOBILE) {
    window.open(note.url, '_blank', 'noopener');
    return;
  }
  let timer;
  const onHide = () => {
    if (document.hidden) clearTimeout(timer);
  };
  document.addEventListener('visibilitychange', onHide, { once: true });
  timer = setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    // 用当前页跳转而不是 window.open，避免移动端把它当弹窗拦截
    if (!document.hidden) window.location.href = note.url;
  }, 1200);
  try {
    window.location.href = appScheme(note);
  } catch {
    clearTimeout(timer);
    window.location.href = note.url;
  }
}

/* ------------------------------------------------------------------ */
/* 弹层                                                                 */
/* ------------------------------------------------------------------ */

function openNoteSheet(noteId) {
  const note = notesById().get(noteId);
  if (!note) return;
  const days = state.data?.days || [];
  const assigned = state.assignments.map?.[noteId];
  const comments = (note.comments || []).slice(0, 6);

  $('#sheetContent').innerHTML = `
    <h2>${esc(note.title)}</h2>
    <div class="meta">${esc(note.author)} · ♡ ${esc(note.likes ?? 0)} · ${esc(note.category || '')}${assigned ? ` · 已排第${assigned}天` : ''}</div>
    ${note.summary ? `<p class="body">${esc(note.summary)}</p>` : ''}
    ${(note.tags || []).length ? `<div class="facts">${note.tags.map((t) => `<span class="fact">#${esc(t)}</span>`).join('')}</div>` : ''}
    ${
      comments.length
        ? `<div class="comments"><h4>评论（${comments.length}）</h4>${comments
            .map((c) => `<div class="comment"><b>${esc(c.author || '网友')}</b>${esc(c.content || '')}</div>`)
            .join('')}</div>`
        : ''
    }
    <div class="row-btns">
      ${days
        .map(
          (d) =>
            `<button class="${assigned === d.n ? 'primary' : ''}" data-assign="${esc(note.id)}" data-day="${d.n}">${assigned === d.n ? '✓ ' : ''}第${d.n}天</button>`
        )
        .join('')}
      <button data-unassign="${esc(note.id)}">移出</button>
    </div>
    <button class="src-big" data-open-app="${esc(note.id)}">在小红书 App 打开</button>
    <a class="web-open" href="${esc(note.url)}" target="_blank" rel="noopener">网页版打开</a>
  `;
  $('#backdrop').classList.add('show');
  $('#sheet').classList.add('show');
}

function closeSheet() {
  $('#backdrop').classList.remove('show');
  $('#sheet').classList.remove('show');
}

/* ------------------------------------------------------------------ */
/* 行程操作                                                             */
/* ------------------------------------------------------------------ */

function ensureAssign() {
  if (!state.assignments.map) state.assignments.map = {};
  if (!state.assignments.order) state.assignments.order = [];
}

function assignNote(noteId, day) {
  ensureAssign();
  const map = state.assignments.map;
  const prev = map[noteId];
  map[noteId] = day;
  const order = state.assignments.order.filter((id) => id !== noteId);
  if (day) {
    // 插到该天最后一个位置：找同一天最后出现的索引
    let insertAt = order.length;
    for (let i = order.length - 1; i >= 0; i--) {
      if (map[order[i]] === day) {
        insertAt = i + 1;
        break;
      }
      if (prev && map[order[i]] === prev) {
        insertAt = i + 1;
        break;
      }
    }
    order.splice(insertAt, 0, noteId);
  }
  state.assignments.order = order;
  persistAssign();
}

function moveNote(noteId, dir) {
  ensureAssign();
  const order = state.assignments.order;
  const idx = order.indexOf(noteId);
  if (idx < 0) return;
  const day = state.assignments.map[noteId];
  // 只在同一天内移动
  let target = dir === 'up' ? idx - 1 : idx + 1;
  while (target >= 0 && target < order.length && state.assignments.map[order[target]] !== day) {
    target += dir === 'up' ? -1 : 1;
  }
  if (target < 0 || target >= order.length) return;
  [order[idx], order[target]] = [order[target], order[idx]];
  persistAssign();
}

function persistAssign() {
  saveLocal(LS_ASSIGN + tripKey(), state.assignments);
  if (state.tab === 'plan') render();
  if (state.tab === 'guide') render();
  if ($('#sheet').classList.contains('show')) closeSheet();
}

/* ------------------------------------------------------------------ */
/* 导出 HTML                                                            */
/* ------------------------------------------------------------------ */

async function toDataUrl(src) {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

async function exportGuide() {
  const d = state.data;
  if (!d) return;
  toast('正在打包…');
  const notes = notesById();
  const coverMap = new Map();
  await Promise.all(
    (d.notes || []).map(async (n) => {
      if (n.cover) coverMap.set(n.id, await toDataUrl(n.cover));
    })
  );

  const total = (d.budget || []).reduce((s, b) => s + (b.amount || 0), 0);
  const stopHtml = (day) =>
    (day.stops || [])
      .map((s) => {
        const srcIds = s.sources || (s.source ? [s.source] : []);
        const srcs = srcIds.map((id) => notes.get(id)).filter(Boolean);
        return `<div class="stop"><div class="t">${esc(s.time || '')}</div><div class="c">
          <h3>${esc(s.title)}</h3>
          <div class="facts">${(s.facts || []).map((f) => `<span>${esc(f.text ?? f)}</span>`).join('')}</div>
          ${s.note ? `<p>${esc(s.note)}</p>` : ''}
          ${srcs.map((src) => `<a href="${esc(src.url)}">来源：${esc(src.title)} · ${esc(src.author)}</a>`).join('')}
        </div></div>`;
      })
      .join('');

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(d.trip?.title || '旅行攻略')}</title>
  <style>
    body{max-width:720px;margin:0 auto;padding:28px 20px 60px;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#23201B;background:#F7F3EC;line-height:1.6}
    h1{font-size:28px;margin:0 0 6px} .sub{color:#7A7267;margin:0 0 24px}
    h2{font-size:18px;margin:32px 0 12px;border-left:4px solid #D9604A;padding-left:10px}
    .day h2 span{font-size:12px;color:#7A7267;font-weight:400;margin-left:8px}
    .stop{display:flex;gap:12px;padding:12px 0;border-bottom:1px dashed #E9E1D4}
    .stop .t{width:54px;flex:none;color:#D9604A;font-weight:700;font-size:12px}
    .stop h3{font-size:15px;margin:0 0 6px}
    .facts{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}
    .facts span{font-size:12px;background:#EFE9DD;border-radius:6px;padding:2px 8px}
    .stop p{margin:0 0 6px;font-size:13px;color:#5E5648}
    .stop a{font-size:12px;color:#D9604A}
    .budget{background:#fff;border:1px solid #E9E1D4;border-radius:12px;padding:14px}
    .b{display:flex;justify-content:space-between;font-size:13px;padding:5px 0;border-bottom:1px solid #F4EEE4}
    .b:last-child{border:0;font-weight:700}
    .links a{display:block;padding:9px 0;color:#23201B;text-decoration:none;border-bottom:1px solid #F0EADE;font-size:14px}
    .links a span{display:block;color:#7A7267;font-size:12px}
    .links .copy{padding:9px 0;border-bottom:1px solid #F0EADE;font-size:14px}
    .links .copy b{display:block;font-weight:600}
    .links .copy span{display:block;color:#7A7267;font-size:12px}
    .check{background:#fff;border:1px solid #E9E1D4;border-radius:12px;padding:8px 14px}
    .check div{padding:6px 0;font-size:14px}
    .tips-x div{padding:9px 0;border-bottom:1px solid #F0EADE}
    .tips-x div:last-child{border-bottom:0}
    .tips-x b{display:block;font-size:14px}
    .tips-x span{color:#5E5648;font-size:13px}
    .sources{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
    .src-card{background:#fff;border:1px solid #E9E1D4;border-radius:10px;overflow:hidden;text-decoration:none;color:inherit}
    .src-card img{width:100%;height:96px;object-fit:cover;display:block;background:#DDD3C2}
    .src-card div{padding:8px}
    .src-card b{font-size:12px;display:block;line-height:1.4}
    .src-card span{font-size:11px;color:#7A7267}
    @media print{body{background:#fff}.stop{break-inside:avoid}}
  </style></head><body>
  <h1>${esc(d.trip?.title || '')}</h1>
  <p class="sub">${esc(d.trip?.subtitle || '')} · ${esc(d.trip?.dateRange || '')}</p>
  ${(d.days || [])
    .map(
      (day) => `<section class="day"><h2>第 ${day.n} 天<span>${esc(day.title)} ${esc(day.date || '')}</span></h2>${stopHtml(day)}</section>`
    )
    .join('')}
  ${
    (d.tips || []).length
      ? `<h2>冬季提醒</h2><div class="tips-x">${(d.tips || [])
          .map((t) => `<div><b>${esc(t.title)}</b><span>${esc(t.text)}</span></div>`)
          .join('')}</div>`
      : ''
  }
  ${
    (d.budget || []).length
      ? `<h2>预算</h2><div class="budget">${(d.budget || [])
          .map((b) => `<div class="b"><span>${esc(b.label)}</span><span>¥${b.amount}</span></div>`)
          .join('')}<div class="b"><span>合计</span><span>¥${total}</span></div></div>`
      : ''
  }
  ${
    (d.links || []).length
      ? `<h2>出行与购票</h2><div class="links">${(d.links || [])
          .map((l) =>
            l.href
              ? `<a href="${esc(l.href)}">${esc(l.title)}<span>${esc(l.sub || '')}</span></a>`
              : `<div class="copy"><b>${esc(l.title)}</b><span>${esc(l.copy || l.sub || '')}（去微信/App 里搜）</span></div>`
          )
          .join('')}</div>`
      : ''
  }
  ${
    (d.checklist || []).length
      ? `<h2>打卡清单</h2><div class="check">${(d.checklist || []).map((c) => `<div>☐ ${esc(c)}</div>`).join('')}</div>`
      : ''
  }
  <h2>来源（${(d.notes || []).length} 篇小红书笔记）</h2>
  <div class="sources">${(d.notes || [])
    .map(
      (n) => `<a class="src-card" href="${esc(n.url)}"><img src="${coverMap.get(n.id) || ''}" alt=""><div><b>${esc(n.title)}</b><span>${esc(n.author)} · ♡ ${esc(n.likes ?? 0)}</span></div></a>`
    )
    .join('')}</div>
  </body></html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(d.trip?.title || '旅行攻略').replace(/[\\/:*?"<>|]/g, '')}-攻略.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('已导出 HTML');
}

/* ------------------------------------------------------------------ */
/* 导入 / 重置                                                          */
/* ------------------------------------------------------------------ */

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data.trip || !Array.isArray(data.notes)) throw new Error('缺少 trip 或 notes 字段');
      state.data = data;
      saveLocal(LS_CUSTOM, data);
      boot();
      toast('已导入新采集包');
    } catch (err) {
      toast(`导入失败：${err.message}`);
    }
  };
  reader.readAsText(file);
}

/* ------------------------------------------------------------------ */
/* 事件绑定                                                             */
/* ------------------------------------------------------------------ */

function bindEvents() {
  $('#tabbar').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (tab) switchTab(tab.dataset.screen);
  });

  $('#btnReload').addEventListener('click', async () => {
    try {
      await loadData();
      boot();
      toast('已刷新');
    } catch (err) {
      toast(err.message);
    }
  });

  // 地点库筛选 + 卡片
  $('#screen-library').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) {
      state.filter = chip.dataset.cat;
      $('#screen-library').innerHTML = renderLibrary();
      return;
    }
    const card = e.target.closest('.note-card');
    if (card) openNoteSheet(card.dataset.note);
  });

  // 攻略页：来源链接直接唤起小红书 / 复制 / 勾选
  $('#screen-guide').addEventListener('click', (e) => {
    const src = e.target.closest('a.src');
    if (src) {
      e.preventDefault();
      openNote(notesById().get(src.dataset.note));
      return;
    }
    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      const text = copyBtn.dataset.copy;
      navigator.clipboard?.writeText(text).then(
        () => toast(`已复制：${text}`),
        () => toast('复制失败，请手动长按')
      );
      return;
    }
    const cb = e.target.closest('[data-check]');
    if (cb) {
      const i = +cb.dataset.check;
      state.checked[i] = cb.checked;
      saveLocal(LS_CHECK + tripKey(), state.checked);
      cb.closest('.check-row').classList.toggle('done', cb.checked);
    }
  });

  // 行程页操作
  $('#screen-plan').addEventListener('click', (e) => {
    const assign = e.target.closest('[data-assign]');
    if (assign) {
      assignNote(assign.dataset.assign, +assign.dataset.day);
      return;
    }
    const remove = e.target.closest('[data-remove]');
    if (remove) {
      assignNote(remove.dataset.remove, null);
      return;
    }
    const move = e.target.closest('[data-move]');
    if (move) {
      moveNote(move.dataset.id, move.dataset.move);
    }
  });

  // 弹层内按钮
  $('#sheetContent').addEventListener('click', (e) => {
    const openApp = e.target.closest('[data-open-app]');
    if (openApp) {
      openNote(notesById().get(openApp.dataset.openApp));
      return;
    }
    const assign = e.target.closest('[data-assign]');
    if (assign) {
      assignNote(assign.dataset.assign, +assign.dataset.day);
      closeSheet();
      return;
    }
    const un = e.target.closest('[data-unassign]');
    if (un) {
      assignNote(un.dataset.unassign, null);
      closeSheet();
    }
  });

  $('#backdrop').addEventListener('click', closeSheet);

  // 我的页
  $('#screen-me').addEventListener('click', async (e) => {
    if (e.target.closest('#btnExport')) return exportGuide();
    if (e.target.closest('#btnResetData')) {
      localStorage.removeItem(LS_CUSTOM);
      await loadData(true);
      boot();
      toast('已恢复内置数据');
      return;
    }
    if (e.target.closest('#btnAi')) {
      toast('AI 润色还没接，先把攻略跑通');
      return;
    }
    if (e.target.closest('#btnInstall')) {
      if (state.installPrompt) {
        state.installPrompt.prompt();
        state.installPrompt = null;
      } else {
        toast('iPhone：Safari 分享 → 添加到主屏幕');
      }
    }
  });

  $('#screen-me').addEventListener('change', (e) => {
    if (e.target.id === 'importFile' && e.target.files[0]) {
      importData(e.target.files[0]);
      e.target.value = '';
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPrompt = e;
    const hint = $('#installHint');
    if (hint) hint.textContent = '点击安装';
  });
}

/* ------------------------------------------------------------------ */
/* 启动                                                                 */
/* ------------------------------------------------------------------ */

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

function boot() {
  state.assignments = loadLocal(LS_ASSIGN + tripKey(), { map: {}, order: [] });
  state.checked = loadLocal(LS_CHECK + tripKey(), {});
  render();
}

async function main() {
  bindEvents();
  try {
    await loadData();
  } catch (err) {
    $('#screen-guide').innerHTML = `<div class="empty">数据没加载出来<br>${esc(err.message)}<br><br>检查 data/trip.json 是否存在</div>`;
    console.error(err);
    return;
  }
  boot();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW 注册失败', e));
  }
}

main();
