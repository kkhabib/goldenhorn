// HUD for the real-time strategy game: resources and population, age, goals,
// selection panel, build menu (only with villagers selected), minimap, toasts and modals.
import { BLD, UNITS, AGES, RES, RES_NAME, RES_ICON, CATS, GOALS } from './rts-data.js';
import { ICONS } from './icons.js';
import { view } from './view.js';

const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const fmt = (n) => { n = Math.floor(n); return Math.abs(n) >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : n.toLocaleString('en-US'); };
const ic = (k) => `<span class="ic">${ICONS[k] || ''}</span>`;
const costH = (cost, res) => Object.entries(cost).map(([k, v]) => `<span data-need="${k}:${v}" class="${res && res[k] < v ? 'no' : ''}">${ic(RES_ICON[k])}${fmt(v)}</span>`).join('');
const DOING = { idle: 'Idle', move: 'Walking', build: 'Building', gather: 'Gathering' };
const KIND_VERB = { tree: 'Chopping wood', berry: 'Picking fruit', farm: 'Farming', fish: 'Fishing', stone: 'Mining stone', gold: 'Mining gold' };
const TRADE = { sell: 60, buy: 130 };

export class UI {
  constructor(game) { this.g = game; this.ready = false; this.dyn = []; }
  get rts() { return this.g.rts; }

  init() {
    const root = document.getElementById('ui');
    root.innerHTML = `
      <div id="top">
        <div id="res" class="panel"></div>
        <div class="btn-round panel cob" id="idleBtn" title="Next idle villager">${ICONS.reaya}<b class="num"></b></div>
        <div id="era" class="panel cob"><div class="y num"></div><div class="n"></div></div>
        <div class="btn-round panel cob" id="menuBtn">${ICONS.menu}</div>
      </div>
      <div id="quest" class="panel"></div>
      <div id="build"><div id="cards" class="panel"></div><div id="cats" class="panel cob"></div></div>
      <div id="tools"><div class="btn-round panel cob" id="xBtn">${ICONS.close}</div></div>
      <div id="hint" class="panel"></div>
      <div id="info" class="panel"></div>
      <div id="toasts"></div>
      <div id="selbox"></div>
      <div id="modal"><div class="panel"></div></div>
      <div id="mini" class="panel"><canvas width="220" height="110"></canvas></div>`;
    this.el = id => document.getElementById(id);
    const cats = this.el('cats');
    for (const c of CATS) {
      const b = $(`<div class="cat" data-k="${c.key}"><span class="ci">${ICONS[c.icon]}</span><span>${c.name}</span></div>`);
      b.onclick = () => this.openCat(this.cat === c.key ? null : c.key);
      cats.appendChild(b);
    }
    this.el('xBtn').onclick = () => this.g.exitBuild();
    this.el('menuBtn').onclick = () => this.menu();
    this.el('idleBtn').onclick = () => this.g.selectIdle();
    this.el('quest').onclick = () => this.el('quest').classList.toggle('min');
    this.initMini();
    this.ready = true;
    this.selection();
    this.tick();
  }

  // ---------- minimap (diamond, like the iso view) ----------
  initMini() {
    const cv = this.miniCv = this.el('mini').querySelector('canvas'), map = this.g.map, W = map.W, H = map.H, S = W + H;
    const cw = cv.width, ch = cv.height, ctx = this.miniCtx = cv.getContext('2d');
    // tile -> minimap pixel
    this.m2 = (x, y) => [(x - y + H) / S * cw, (x + y) / S * ch];
    this.mInv = (px, py) => { const a = px / cw * S - H, b = py / ch * S; return [(a + b) / 2, (b - a) / 2]; };
    const idx = this.miniIdx = new Int32Array(cw * ch).fill(-1);
    const base = this.miniBase = ctx.createImageData(cw, ch);
    for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
      const [x, y] = this.mInv(px + 0.5, py + 0.5), ix = Math.floor(x), iy = Math.floor(y), k = (py * cw + px) * 4;
      if (!map.inside(ix, iy)) { base.data[k + 3] = 0; continue; }
      const i = iy * W + ix; idx[py * cw + px] = i;
      let c;
      if (!map.region[i]) c = [44, 96, 120];
      else if (map.treeDensity[i] > 0.45) c = [52, 92, 40];
      else c = [112, 142, 70];
      base.data[k] = c[0]; base.data[k + 1] = c[1]; base.data[k + 2] = c[2]; base.data[k + 3] = 255;
    }
    this.miniImg = ctx.createImageData(cw, ch);
    cv.onclick = (e) => {
      // offsetX/Y are in the canvas's own (unrotated) space
      const [x, y] = this.mInv(e.offsetX / cv.clientWidth * cw, e.offsetY / cv.clientHeight * ch);
      this.g.focus(Math.max(4, Math.min(map.W - 4, x)), Math.max(4, Math.min(map.H - 4, y)));
    };
  }
  drawMini() {
    const rts = this.rts, ctx = this.miniCtx, img = this.miniImg, base = this.miniBase.data, d = img.data, idx = this.miniIdx;
    for (let p = 0; p < idx.length; p++) {
      const i = idx[p], k = p * 4;
      if (i < 0) { d[k + 3] = 0; continue; }
      d[k + 3] = 255;
      if (!rts.explored[i]) { d[k] = base[k] * 0.2 + 8; d[k + 1] = base[k + 1] * 0.2 + 8; d[k + 2] = base[k + 2] * 0.2 + 10; continue; }
      const f = rts.vis[i] ? 1 : 0.55;
      d[k] = base[k] * f; d[k + 1] = base[k + 1] * f; d[k + 2] = base[k + 2] * f;
    }
    ctx.putImageData(img, 0, 0);
    const W = this.g.map.W;
    // resources you have seen
    const col = { stone: '#c9c3b5', gold: '#f2cf4a', berry: '#e0607a' };
    for (const o of rts.nodes) {
      if (o.kind === 'tree' || o.amt <= 0 || !rts.explored[(o.y | 0) * W + (o.x | 0)]) continue;
      const [x, y] = this.m2(o.x, o.y); ctx.fillStyle = col[o.kind]; ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    ctx.fillStyle = '#d33b2f';
    for (const b of rts.s.b) { const [x, y] = this.m2(b.x + b.w / 2, b.y + b.d / 2), s = Math.max(2.5, b.w * 1.2); ctx.fillRect(x - s / 2, y - s / 2, s, s); }
    ctx.fillStyle = '#ffffff';
    for (const u of rts.units) { const [x, y] = this.m2(u.x, u.y); ctx.fillRect(x - 1, y - 1, 2, 2); }
    // the camera's view
    const P = (sx, sy) => { const p = this.g.rig.pick(sx, sy); return this.m2(p.x, p.z); };
    const c = [P(0, 0), P(view.W, 0), P(view.W, view.H), P(0, view.H)];
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(...c[0]); for (const q of c.slice(1)) ctx.lineTo(...q); ctx.closePath(); ctx.stroke();
  }

  // ---------- build menu ----------
  openCat(k) {
    this.cat = k;
    document.querySelectorAll('.cat').forEach(e => e.classList.toggle('on', e.dataset.k === k));
    this.el('cards').classList.toggle('open', !!k);
    if (!k) { if (this.g.mode) this.g.exitBuild(); return; }
    this.renderCards();
  }
  closeCards() { if (this.cat && !this.g.mode) this.openCat(null); }
  renderCards() {
    const cards = this.el('cards'), rts = this.rts;
    cards.innerHTML = '';
    for (const [type, d] of Object.entries(BLD)) {
      if (d.cat !== this.cat) continue;
      const locked = !rts.unlocked(type);
      const done = d.unique && rts.s.b.some(b => b.type === type);
      const lock = locked ? AGES[d.age].name : done ? 'Already built' : '';
      const c = $(`<div class="card ${lock ? 'locked' : ''} ${this.g.mode?.type === type ? 'on' : ''}"><div class="im"><img src="${import.meta.env.BASE_URL}sprites/thumb_${type}.png"/></div><div class="nm">${d.name}</div><div class="cost num">${costH(d.cost, rts.s.res)}</div>${lock ? `<div class="lk">${locked ? 'Needs<br>' : ''}${lock}</div>` : ''}</div>`);
      c.onclick = (e) => {
        e.stopPropagation();
        if (lock) { this.toast(locked ? `<b>${d.name}</b> needs the ${lock}` : `Only one ${d.name} can be built`); return; }
        if (this.g.mode?.type === type) { this.g.exitBuild(); return; }
        if (!rts.affordable(d.cost)) { this.toast('Not enough resources'); this.sfx('no'); return; }
        this.g.enterBuild(type); this.renderCards();
        this.toast(d.desc, 3500);
      };
      cards.appendChild(c);
    }
  }
  buildMode(on) {
    this.el('tools').classList.toggle('on', on);
    document.body.classList.toggle('building', on);
    if (!on) { this.el('hint').classList.remove('on'); if (this.cat) this.renderCards(); }
  }
  hint(msg) {
    const h = this.el('hint'), d = this.g.mode && BLD[this.g.mode.type];
    h.innerHTML = msg || (d?.paint ? 'Drag to lay a road · two fingers move the map' : 'Drag to position, let go to build · two fingers move the map');
    h.classList.toggle('bad', !!msg); h.classList.add('on');
  }

  // ---------- selection panel ----------
  selection() {
    if (!this.ready) return;
    const units = this.g.selUnits(), b = this.g.sel.b;
    this.el('build').classList.toggle('on', units.length > 0);
    if (!units.length) { this.openCat(null); }
    if (units.length) this.renderUnits(units);
    else if (b) this.renderBuilding(b);
    else this.hideInfo();
  }
  hideInfo() { this.el('info').classList.remove('on'); this.infoKey = null; this.dyn = []; }
  panel(key, html, bind) {
    const el = this.el('info');
    if (key === this.infoKey && el.classList.contains('on')) { for (const f of this.dyn) f(); return; }
    this.infoKey = key; this.dyn = [];
    el.innerHTML = `<div class="x" data-x>${ICONS.close}</div>` + html;
    el.classList.add('on');
    el.querySelector('[data-x]').onclick = () => this.g.select([]);
    bind?.(el);
    for (const f of this.dyn) f();
  }
  unitLine(u) {
    const t = u.task;
    if (t.k === 'gather') return KIND_VERB[t.kind] || 'Gathering';
    if (t.k === 'build') { const b = this.rts.byId.get(t.bid); return b ? `Building a ${BLD[b.type].name.toLowerCase()}` : 'Building'; }
    return DOING[t.k];
  }
  renderUnits(units) {
    const n = units.length, key = 'u:' + units.map(u => u.id).join(',');
    const html = `<div class="hd"><h3>${n === 1 ? 'Villager' : n + ' villagers'}</h3><div class="sub" data-d="doing"></div></div><div class="bd">
      <div class="row" data-d="carry"></div>
      <div class="sub long">Tap trees, fruit, stone, gold, a farm or a construction site to put ${n === 1 ? 'this villager' : 'them'} to work. Tap open ground to walk there.</div>
      <div class="btns"><div class="btn ghost" data-stop>Stop</div><div class="btn" data-more>${n === 1 ? 'Select all idle' : 'Keep one'}</div></div></div>`;
    this.panel(key, html, el => {
      el.querySelector('[data-stop]').onclick = () => { for (const u of this.g.selUnits()) this.rts.setIdle(u); this.selection(); };
      el.querySelector('[data-more]').onclick = () => {
        const us = this.g.selUnits();
        if (us.length === 1) { const idle = this.rts.units.filter(u => u.task.k === 'idle'); if (idle.length) this.g.select(idle); else this.toast('No idle villagers'); }
        else this.g.select([us[0]]);
      };
      const doing = el.querySelector('[data-d=doing]'), carry = el.querySelector('[data-d=carry]');
      this.dyn.push(() => {
        const us = this.g.selUnits();
        if (us.length === 1) doing.textContent = this.unitLine(us[0]);
        else { const c = {}; for (const u of us) { const l = this.unitLine(u); c[l] = (c[l] || 0) + 1; } doing.textContent = Object.entries(c).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(' · '); }
        const tot = {}; for (const u of us) if (u.carry?.n >= 1) tot[u.carry.k] = (tot[u.carry.k] || 0) + u.carry.n;
        carry.innerHTML = Object.keys(tot).length ? 'Carrying ' + Object.entries(tot).map(([k, v]) => `${ic(RES_ICON[k])}<b class="num">${Math.floor(v)}</b>`).join(' ') : '<span class="sub">Carrying nothing</span>';
      });
    });
  }
  renderBuilding(b) {
    const rts = this.rts, d = BLD[b.type];
    if (!rts.byId.has(b.id)) { this.g.select([]); return; }
    const aging = rts.s.aging?.bid === b.id;
    const key = `b:${b.id}:${b.done}:${aging}:${rts.s.age}:${b.queue?.length || 0}`;
    let h = `<div class="hd"><h3>${d.name}</h3><div class="sub">${b.done ? (d.pop ? `Houses ${d.pop} people` : d.drop ? 'Takes ' + d.drop.join(', ') : '') : 'Under construction'}</div></div><div class="bd">`;
    if (!b.done) {
      h += `<div class="row"><div class="bar"><i data-d="prog"></i></div><span class="num" data-d="pct"></span></div><div class="sub long">Select villagers and tap the site to build it. More villagers build faster.</div>`;
    } else {
      h += `<div class="sub long">${d.desc}</div><div class="rule long"></div>`;
      if (d.field) h += `<div class="row">${ic('grain')} <span data-d="food"></span>&nbsp;food left</div>`;
      if (b.type === 'fishery') h += `<div class="row">${ic('fish')} <span data-d="fish"></span>&nbsp;fish left</div>`;
      if (d.train) {
        const u = UNITS.villager;
        h += `<div class="row" style="font-family:Cinzel,serif;font-size:13px;font-weight:700;color:var(--goldD)">TRAIN</div>
          <div class="row"><div class="btn" data-train style="flex:1">${ic('reaya')} Villager <span class="cost num">${costH(u.cost)}</span></div><div class="btn ghost" data-cancel ${b.queue.length ? '' : 'disabled'}>✕</div></div>
          <div class="row" data-d="queue"></div>`;
        const r = rts.ageReq();
        if (r) {
          h += `<div class="rule"></div><div class="row" style="font-family:Cinzel,serif;font-size:13px;font-weight:700;color:var(--goldD)">${aging ? 'ADVANCING TO' : 'NEXT AGE'} · ${r.next.name.toUpperCase()}</div>`;
          if (aging) h += `<div class="row"><div class="bar good"><i data-d="age"></i></div><span class="num" data-d="agepct"></span></div>`;
          else {
            h += `<div class="sub long">${r.next.text}</div><div class="sub" style="margin:4px 0">Needs two of: ${r.pool.map(k => `<span class="${rts.countDone(k) ? 'ok' : ''}">${BLD[k].name}</span>`).join(', ')}</div>`;
            h += `<div class="btns"><div class="btn gold" data-age>Advance <span class="cost num">${costH(r.next.cost)}</span></div></div>`;
          }
        }
      }
      if (d.trade) {
        h += `<div class="row sub">Sell 100 for ${TRADE.sell} gold, buy 100 for ${TRADE.buy} gold.</div>`;
        for (const k of ['food', 'wood', 'stone']) h += `<div class="row">${ic(RES_ICON[k])}<span style="width:44px">${RES_NAME[k]}</span><div class="btn ghost" data-sell="${k}" style="flex:1;padding:6px">Sell</div><div class="btn" data-buy="${k}" style="flex:1;padding:6px">Buy</div></div>`;
      }
    }
    const deletable = b.type !== 'kervansaray' || rts.countDone('kervansaray') > 1;
    if (deletable) h += `<div class="btns"><div class="btn red" data-del>${b.done ? 'Delete' : 'Cancel and refund'}</div></div>`;
    h += '</div>';
    this.panel(key, h, el => {
      const q = s => el.querySelector(s);
      q('[data-del]') && (q('[data-del]').onclick = () => { rts.remove(b, true); this.g.select([]); });
      q('[data-train]') && (q('[data-train]').onclick = () => { const e = rts.train(b, 'villager'); if (e) { this.toast(e); this.sfx('no'); } else this.sfx('ok'); this.selection(); });
      q('[data-cancel]') && (q('[data-cancel]').onclick = () => { rts.cancel(b); this.selection(); });
      q('[data-age]') && (q('[data-age]').onclick = () => { const e = rts.advance(b); if (e) { this.toast(e); this.sfx('no'); } else { this.sfx('quest'); this.toast(`Advancing to the <b>${AGES[rts.s.age + 1].name}</b>`); } this.selection(); });
      el.querySelectorAll('[data-sell]').forEach(x => x.onclick = () => { const k = x.dataset.sell; if (rts.s.res[k] < 100) return this.toast(`Not enough ${k}`); rts.s.res[k] -= 100; rts.s.res.gold += TRADE.sell; this.sfx('ok'); this.tick(); });
      el.querySelectorAll('[data-buy]').forEach(x => x.onclick = () => { const k = x.dataset.buy; if (rts.s.res.gold < TRADE.buy) return this.toast('Not enough gold'); rts.s.res.gold -= TRADE.buy; rts.s.res[k] += 100; this.sfx('ok'); this.tick(); });
      const set = (k, f) => { const e = q(`[data-d=${k}]`); if (e) this.dyn.push(() => f(e)); };
      set('prog', e => e.style.width = (b.prog * 100) + '%');
      set('pct', e => e.textContent = Math.floor(b.prog * 100) + '%');
      set('food', e => e.textContent = fmt(b.food));
      set('fish', e => e.textContent = fmt(b.fish));
      set('age', e => e.style.width = ((rts.s.aging?.t || 0) / AGES[rts.s.age + 1].time * 100) + '%');
      set('agepct', e => e.textContent = Math.floor((rts.s.aging?.t || 0) / AGES[rts.s.age + 1].time * 100) + '%');
      set('queue', e => {
        if (!b.queue.length) { e.innerHTML = '<span class="sub">Nothing in training</span>'; return; }
        const f = b.queue[0];
        e.innerHTML = `${ic('reaya')}<b class="num">${b.queue.length}</b><div class="bar"><i style="width:${f.t / UNITS[f.u].time * 100}%"></i></div>${f.blocked ? '<span class="bad">Build houses</span>' : ''}`;
      });
      el.querySelectorAll('[data-need]').forEach(x => this.dyn.push(() => { const [k, v] = x.dataset.need.split(':'); x.classList.toggle('no', rts.s.res[k] < +v); }));
    });
  }
  showNode(o) {
    const names = { tree: 'Tree', berry: 'Fruit bushes', stone: 'Stone', gold: 'Gold' };
    this.panel('n:' + o.i, `<div class="hd"><h3>${names[o.kind]}</h3></div><div class="bd"><div class="row">${ic(RES_ICON[{ tree: 'wood', berry: 'food', stone: 'stone', gold: 'gold' }[o.kind]])}<b class="num" data-d="amt"></b>&nbsp;left</div>
      <div class="sub">Select villagers, then tap here to gather it. Build a ${o.kind === 'tree' ? 'lumber camp' : o.kind === 'berry' ? 'mill' : 'mining camp'} close by so they walk less.</div></div>`,
      el => { const a = el.querySelector('[data-d=amt]'); this.dyn.push(() => a.textContent = fmt(o.amt)); });
  }

  // ---------- per tick ----------
  tick() {
    if (!this.ready) return;
    const rts = this.rts, s = rts.s;
    let h = '';
    for (const k of RES) h += `<div class="chip num" title="${RES_NAME[k]}">${ic(RES_ICON[k])}${fmt(s.res[k])}</div>`;
    const cap = rts.popCap(), pop = s.units.length;
    h += `<div class="sep"></div><div class="chip num ${pop >= cap ? 'full' : ''}">${ic('reaya')}${pop}/${cap}</div>`;
    if (h !== this.lastRes) { this.el('res').innerHTML = h; this.lastRes = h; }
    const idle = s.units.filter(u => u.task.k === 'idle').length, ib = this.el('idleBtn');
    ib.classList.toggle('has', idle > 0); ib.querySelector('b').textContent = idle || '';
    this.el('era').querySelector('.y').textContent = AGES[s.age].name;
    this.el('era').querySelector('.n').textContent = s.aging ? `Advancing… ${Math.floor(s.aging.t / AGES[s.age + 1].time * 100)}%` : `Year ${rts.year}`;
    const gl = GOALS[s.goal];
    const qh = gl ? `<div class="h">${ic('scroll')}GOAL ${s.goal + 1} OF ${GOALS.length}</div><div class="t">${gl.text}</div><div class="r num">Reward ${Object.entries(gl.reward).map(([k, v]) => `<span>${ic(RES_ICON[k])} ${fmt(v)}</span>`).join(' ')}</div>`
      : `<div class="h">${ic('scroll')}ALL GOALS COMPLETE</div><div class="t">Istanbul is yours. Keep building.</div>`;
    if (qh !== this.lastQ) { this.el('quest').innerHTML = qh; this.lastQ = qh; }
    if (this.g.sel.units.size) { if (!this.g.selUnits().length) this.g.select([]); else this.renderUnits(this.g.selUnits()); }
    else if (this.g.sel.b) this.renderBuilding(this.g.sel.b);
    else if (this.el('info').classList.contains('on')) for (const f of this.dyn) f();
    if (this.cat) this.el('cards').querySelectorAll('[data-need]').forEach(x => { const [k, v] = x.dataset.need.split(':'); x.classList.toggle('no', s.res[k] < +v); });
    if ((this.miniN = (this.miniN || 0) + 1) % 2 === 0) this.drawMini();
  }

  onEvent(type, d) {
    if (type === 'goal') { this.toast(`<b>Goal complete</b><br>${d.text}`, 4000); this.sfx('quest'); }
    else if (type === 'age') {
      const a = AGES[d];
      this.sfx('quest');
      this.modal(`<div class="kicker">A NEW AGE · ${a.year}</div><h2>${a.name}</h2><div class="rule"></div><p>${AGES[d].text || ''}</p>${AGES[d + 1] ? `<p class="small">${AGES[d + 1].text}</p>` : ''}<div class="btns"><div class="btn" data-close>Continue</div></div>`);
      if (this.cat) this.renderCards();
    } else if (type === 'msg') {
      const now = performance.now();
      if (d !== this.lastMsg || now - this.lastMsgT > 5000) { this.toast(d); this.lastMsg = d; this.lastMsgT = now; }
    } else if (type === 'trained') this.sfx('sel');
  }

  toast(html, ms = 2500) {
    const t = $(`<div class="toast panel">${html}</div>`);
    const box = this.el('toasts'); box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, ms);
  }
  modal(html) {
    const m = this.el('modal'); m.querySelector('.panel').innerHTML = html; m.classList.add('on');
    m.querySelectorAll('[data-close]').forEach(b => b.onclick = () => m.classList.remove('on'));
    return m;
  }
  welcome() {
    setTimeout(() => this.modal(`<div class="kicker">KONSTANTİNİYYE · 1453</div><h2>Golden Horn</h2><div class="rule"></div>
      <p>You start with a caravanserai and four villagers near the old forum. Gather food, wood, stone and gold, build up the city, and lead it through four ages to the Süleymaniye Mosque.</p>
      <p class="small">Tap a villager to select it, then tap a tree, fruit bush or rock to gather. Double-tap a villager to select everyone on screen, or hold and drag to draw a box. Pinch to zoom, drag to move the map. Tap the caravanserai to train more villagers.</p>
      <div class="btns"><div class="btn" data-close>Begin</div></div>`), 400);
  }
  offline(rep) {
    const h = Math.floor(rep.seconds / 3600), m = Math.floor(rep.seconds % 3600 / 60);
    let gains = '';
    for (const k of RES) { const d = rep.after[k] - rep.before[k]; if (Math.abs(d) >= 1) gains += `<div class="chip num">${ic(RES_ICON[k])}${d > 0 ? '+' : ''}${fmt(d)}</div>`; }
    this.modal(`<div class="kicker">${h ? h + ' H ' : ''}${m} MIN AWAY</div><h2>While you were away</h2><div class="rule"></div><div class="gains">${gains || '<span class="small">Your villagers were idle.</span>'}</div>
      <p class="small">Villagers keep gathering while you are gone, up to 4 hours at a time.</p><div class="btns"><div class="btn" data-close>Continue</div></div>`);
  }
  menu() {
    const m = this.modal(`<div class="kicker">${AGES[this.rts.s.age].name.toUpperCase()} · ${this.rts.year}</div><h2>Golden Horn</h2><div class="rule"></div>
      <p class="small">Your game is saved on this device automatically.</p>
      <div class="btns"><div class="btn" data-close>Resume</div><div class="btn ghost" data-save>Save now</div></div>
      <div class="btns"><div class="btn red" data-reset>New game</div></div>`);
    m.querySelector('[data-save]').onclick = () => { this.g.save(); this.toast('Saved'); m.classList.remove('on'); };
    m.querySelector('[data-reset]').onclick = () => {
      if (m.dataset.confirm) { localStorage.removeItem('goldenhorn-rts-v1'); this.g.noSave = true; location.reload(); }
      else { m.dataset.confirm = 1; m.querySelector('[data-reset]').textContent = 'Tap again to start over'; }
    };
    delete m.dataset.confirm;
  }
  sfx(kind) {
    try {
      const ctx = this.ac || (this.ac = new (window.AudioContext || window.webkitAudioContext)());
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      const F = { sel: [520, 0.06], ok: [330, 0.1], place: [196, 0.18], done: [392, 0.35], quest: [660, 0.5], no: [140, 0.15] }[kind] || [300, 0.1];
      o.type = kind === 'no' ? 'square' : 'triangle';
      o.frequency.value = F[0];
      if (kind === 'quest' || kind === 'done') o.frequency.setValueAtTime(F[0] * 1.5, t + 0.12);
      g.gain.setValueAtTime(kind === 'sel' ? 0.04 : 0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + F[1]);
      o.connect(g).connect(ctx.destination); o.start(); o.stop(t + F[1] + 0.05);
    } catch (e) { }
  }
}
