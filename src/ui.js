import * as THREE from 'three';
import { BUILDINGS, CATS, GOODS, GOOD_ORDER, TIERS, ERAS, REGION_COST } from './data.js';
import { ICONS } from './icons.js';
import * as M from './models.js';
import { view } from './view.js';

const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const fmt = (n) => { n = Math.floor(n); return Math.abs(n) >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : n.toLocaleString('en-US'); };
const ic = (k) => `<span class="ic">${ICONS[k] || ''}</span>`;
const STATUS = { ok: 'Working', workers: 'Not enough workers', input: 'Waiting for input goods', full: 'Storage full', money: 'Not enough akçe' };

export class UI {
  constructor(game) { this.g = game; this.ready = false; }

  init() {
    const root = document.getElementById('ui');
    root.innerHTML = `
      <div id="top">
        <div id="res" class="panel"></div>
        <div id="era" class="panel cob"><div class="y num"></div><div class="n"></div></div>
        <div class="btn-round panel cob" id="menuBtn">${ICONS.menu}</div>
      </div>
      <div id="quest" class="panel"></div>
      <div id="build"><div id="cards" class="panel"></div><div id="cats" class="panel cob"></div></div>
      <div id="tools"><div class="btn-round panel cob" id="rotBtn">${ICONS.rotate}</div><div class="btn-round panel cob" id="xBtn">${ICONS.close}</div></div>
      <div id="hint" class="panel"></div>
      <div id="info" class="panel"></div>
      <div id="toasts"></div>
      <div id="modal"><div class="panel"></div></div>
      <div id="mini" class="panel"><canvas width="128" height="166"></canvas></div>`;
    this.el = id => document.getElementById(id);
    this.thumbs = this.renderThumbs();
    const cats = this.el('cats');
    for (const c of CATS) {
      const b = $(`<div class="cat" data-k="${c.key}"><span class="ci">${ICONS['c_' + c.key]}</span><span>${c.name}</span></div>`);
      b.onclick = () => this.openCat(this.cat === c.key ? null : c.key);
      cats.appendChild(b);
    }
    this.el('rotBtn').onclick = () => this.g.rotateGhost();
    this.el('xBtn').onclick = () => { this.g.exitBuild(); };
    this.el('menuBtn').onclick = () => this.menu();
    this.el('quest').onclick = () => this.el('quest').classList.toggle('min');
    this.drawMini();
    this.el('mini').onclick = (e) => {
      const c = e.currentTarget.querySelector('canvas');
      this.g.rig.flyTo(e.offsetX / c.clientWidth * this.g.map.W, e.offsetY / c.clientHeight * this.g.map.H);
    };
    this.ready = true;
    this.tick();
  }

  renderThumbs() {
    const size = 152;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(size, size * 0.74); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#dde8f5', '#7a6a50', 1.6));
    const dl = new THREE.DirectionalLight('#ffe6c0', 2.6); dl.position.set(-3, 5, 4); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1 / 0.74, 0.1, 100);
    const out = {};
    r.localClippingEnabled = true;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.01)] });
    for (const type of Object.keys(BUILDINGS)) {
      const key = type === 'house' ? 'house1' : type;
      const geo = M.MODELS[key][type === 'house' ? 2 : type === 'road' ? 15 : 0];
      const mesh = new THREE.Mesh(geo, mat); sc.add(mesh);
      const bb = new THREE.Box3().setFromObject(mesh); bb.min.y = Math.max(bb.min.y, 0);
      const c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).length();
      cam.position.set(c.x + s * 0.8, c.y + s * 0.75, c.z + s * 1.1); cam.lookAt(c);
      r.render(sc, cam);
      out[type] = r.domElement.toDataURL();
      sc.remove(mesh);
    }
    r.dispose(); r.forceContextLoss?.();
    return out;
  }

  drawMini() {
    const cv = this.el('mini').querySelector('canvas'), ctx = cv.getContext('2d');
    const map = this.g.map, img = ctx.createImageData(cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const mx = Math.floor(x / cv.width * map.W), my = Math.floor(y / cv.height * map.H), i = my * map.W + mx;
      const r = map.region[i], k = (y * cv.width + x) * 4;
      if (!r) { img.data[k] = 40; img.data[k + 1] = 92; img.data[k + 2] = 112; }
      else if (this.g.sim.ownedId(r)) { img.data[k] = 196; img.data[k + 1] = 178; img.data[k + 2] = 112; }
      else { img.data[k] = 120; img.data[k + 1] = 132; img.data[k + 2] = 96; }
      img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this.miniBase = ctx.getImageData(0, 0, cv.width, cv.height);
  }
  drawMiniCam() {
    const cv = this.el('mini').querySelector('canvas'), ctx = cv.getContext('2d');
    ctx.putImageData(this.miniBase, 0, 0);
    const t = this.g.rig.target, map = this.g.map;
    const x = t.x / map.W * cv.width, y = t.z / map.H * cv.height, r = Math.max(3, this.g.rig.dist / map.W * cv.width * 0.8);
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  }

  openCat(k) {
    this.cat = k;
    document.querySelectorAll('.cat').forEach(e => e.classList.toggle('on', e.dataset.k === k));
    const cards = this.el('cards');
    cards.classList.toggle('open', !!k);
    if (!k) { this.g.exitBuild(); return; }
    this.renderCards();
  }
  renderCards() {
    const cards = this.el('cards'), sim = this.g.sim;
    cards.innerHTML = '';
    for (const [type, d] of Object.entries(BUILDINGS)) {
      if (d.cat !== this.cat) continue;
      const unlocked = sim.isUnlocked(type);
      const cost = Object.entries(d.cost).map(([k, v]) => {
        const have = k === 'akce' ? sim.s.akce : sim.s.goods[k];
        return `<span class="${have < v ? 'no' : ''}">${ic(k)}${fmt(v)}</span>`;
      }).join('');
      let lock = '';
      if (!unlocked) {
        if (d.era && sim.s.era < d.era) lock = ERAS[d.era].name;
        else lock = Object.entries(d.unlock).map(([k, v]) => `${v} ${TIERS.find(t => t.key === k).plural.toLowerCase()}`).join(', ');
      }
      const c = $(`<div class="card ${unlocked ? '' : 'locked'} ${this.g.mode?.type === type ? 'on' : ''}"><div class="im"><img src="${this.thumbs[type]}"/></div><div class="nm">${d.name}</div><div class="cost num">${cost}</div>${lock ? `<div class="lk">Needs<br>${lock}</div>` : ''}</div>`);
      c.onclick = () => {
        if (!unlocked) { this.toast(`<b>${d.name}</b> unlocks with ${lock}`); return; }
        if (this.g.mode?.type === type) { this.g.exitBuild(); return; }
        this.g.enterBuild(type); this.renderCards();
        this.toast(`${d.desc}`, 3500);
      };
      cards.appendChild(c);
    }
  }
  buildMode(on, type) {
    this.el('tools').classList.toggle('on', on);
    this.el('rotBtn').style.display = on && BUILDINGS[type].size[0] !== BUILDINGS[type].size[1] ? '' : 'none';
    if (!on) { this.el('hint').classList.remove('on'); if (this.cat) this.renderCards(); }
  }
  hint(msg, chk) {
    const h = this.el('hint');
    const d = this.g.mode && BUILDINGS[this.g.mode.type];
    const base = d?.paint ? 'Drag to build in a row · two fingers move the map' : 'Drag to position, let go to build · two fingers move the map';
    if (msg && chk?.claim) msg += ` (${this.g.map.regionById[chk.claim].name})`;
    h.innerHTML = msg || base; h.classList.toggle('bad', !!msg); h.classList.add('on');
  }

  tick() {
    if (!this.ready) return;
    const sim = this.g.sim, s = sim.s, pop = sim.pop, rates = sim.rates || { net: 0 };
    const cap = sim.cap();
    let h = `<div class="chip money num">${ic('akce')}${fmt(s.akce)}<span class="rate ${rates.net < 0 ? 'neg' : ''}">${rates.net >= 0 ? '+' : ''}${fmt(rates.net)}/m</span></div><div class="sep"></div>`;
    for (const t of TIERS) if (pop[t.key] || t.key === 'reaya') h += `<div class="chip num">${ic(t.key)}${fmt(pop[t.key])}</div>`;
    h += '<div class="sep"></div>';
    for (const g of GOOD_ORDER) {
      const v = s.goods[g];
      if (v <= 0 && !['wood', 'stone', 'fish'].includes(g)) continue;
      h += `<div class="chip num ${v >= cap ? 'full' : v < 1 ? 'zero' : ''}">${ic(g)}${Math.floor(v)}</div>`;
    }
    this.el('res').innerHTML = h;
    const era = ERAS[s.era];
    this.el('era').querySelector('.y').textContent = `${sim.year}`;
    this.el('era').querySelector('.n').textContent = era.name;
    const q = sim.activeQuest();
    const qh = q ? `<div class="h">${ic('scroll')}FIRMAN OF THE SULTAN</div><div class="t">${q.text}</div><div class="r num">Reward ${Object.entries(q.reward).map(([k, v]) => `<span>${ic(k)} ${fmt(v)}</span>`).join(' ')}</div>`
      : `<div class="h">${ic('scroll')}ALL FIRMANS FULFILLED</div><div class="t">More arrive with future updates.</div>`;
    if (qh !== this.lastQ) { this.el('quest').innerHTML = qh; this.lastQ = qh; }
    if (this.g.selected && this.el('info').classList.contains('on')) this.showInfo(this.g.selected, true);
    if (this.cat && (this.tickN = (this.tickN || 0) + 1) % 3 === 0) this.renderCards();
    this.drawMiniCam();
  }

  onSim(type, d) {
    if (!this.ready || this.g.sim.silent) return;
    if (type === 'quest') { this.toast(`<b>Firman fulfilled</b><br>${d.text}`, 4000); this.sfx('quest'); }
    if (type === 'unlock') this.toast(`<b>New building:</b> ${BUILDINGS[d].name}`, 4000);
    if (type === 'tier') this.toast(`<b>Artisans</b> can now settle! Give peasants fish and faith, and keep timber in stock.`, 6000);
    if (type === 'era') this.modal(`<div class="kicker">A NEW AGE · ${ERAS[d].year}</div><h2>${ERAS[d].name}</h2><div class="rule"></div><p class="small">${ERAS[d].sub}</p><p>Your city has entered a new age. Merchants, coffee and the Süleymaniye Mosque are now available.</p><div class="btns"><div class="btn" data-close>Continue</div></div>`);
    if (type === 'claim') { this.drawMini(); this.toast(`<b>${this.g.map.regionByKey[d].name}</b> is now yours`); }
    if (type === 'upgrade' && d.tier === 1 && !this.firstArtisan) { this.firstArtisan = true; this.toast('<b>Your first artisans moved in!</b>', 4000); }
  }

  showInfo(b, refresh = false) {
    const d = BUILDINGS[b.type], sim = this.g.sim, el = this.el('info');
    if (!sim.byId.has(b.id)) { this.g.select(null); return; }
    const owned = sim.ownedId(b.r);
    let h = `<div class="x" data-x>${ICONS.close}</div>`;
    if (b.type === 'house') {
      const T = TIERS[b.tier];
      h += `<div class="hd"><h3>${T.name}' house</h3><div class="sub">${owned ? '' : 'Not your region yet · '}${b.res} of ${T.max} residents</div></div><div class="bd">`;
      h += `<div class="row">${ic(T.key)}<span style="font-size:13px;color:var(--ink2)">Happiness</span><div class="bar good"><i style="width:${(b.h ?? 0) * 100}%"></i></div></div><div class="rule"></div>`;
      for (const g of Object.keys(T.goods)) {
        const ok = b.cov?.market && (sim.supply?.[g] ?? 0) > 0.9;
        h += `<div class="row">${ic(g)}${GOODS[g].name} <span class="${ok ? 'ok' : 'bad'}" style="margin-left:auto">${ok ? '✓' : b.cov?.market ? 'short' : 'no market'}</span></div>`;
      }
      for (const sv of T.services) {
        const ok = b.cov?.[sv];
        h += `<div class="row">${ic('c_public')}${BUILDINGS[sv].name} <span class="${ok ? 'ok' : 'bad'}" style="margin-left:auto">${ok ? '✓' : 'out of reach'}</span></div>`;
      }
      const next = TIERS[b.tier + 1];
      if (next) h += `<div class="sub" style="margin-top:6px">${sim.tierUnlocked(b.tier + 1) ? `Meets all needs and has ${T.upgrade ? Object.entries(T.upgrade).map(([k, v]) => v + ' ' + GOODS[k].name.toLowerCase()).join(' + ') : ''} in stock: becomes a ${next.name.toLowerCase()} house.` : `${next.plural} unlock later.`}</div>`;
    } else {
      h += `<div class="hd"><h3>${d.name}</h3></div><div class="bd"><div class="sub">${d.desc}</div><div class="rule"></div>`;
      if (d.cycle) {
        const st = b.st || 'ok';
        h += `<div class="row"><span>${owned ? STATUS[st] : 'Inactive (region not claimed)'}</span></div>`;
        h += `<div class="row"><div class="bar"><i style="width:${(b.p || 0) * 100}%"></i></div><span class="num" style="font-size:12px">${Math.round((b.eff ?? 1) * 100)}%</span></div>`;
        const io = [...Object.keys(d.in || {}).map(g => `${ic(g)}${GOODS[g].name}`), '→', ...Object.keys(d.out).map(g => `${ic(g)}${GOODS[g].name}`)];
        h += `<div class="row">${d.in ? io.join(' ') : io.slice(1).join(' ')}</div>`;
        h += `<div class="row sub num">${(60 / d.cycle).toFixed(1)} per minute at full work · upkeep ${d.upkeep || 0}/m</div>`;
        for (const [k, v] of Object.entries(d.workers || {})) h += `<div class="row sub">${ic(k)} ${v} ${TIERS.find(t => t.key === k).plural.toLowerCase()} work here</div>`;
      } else if (d.radius) {
        h += `<div class="row sub">Reach: ${d.radius} tiles · upkeep ${d.upkeep || 0}/m</div>`;
      }
    }
    if (b.type !== 'market' || sim.count('market') > 1) h += `<div class="btns"><div class="btn red" data-demolish>Demolish</div></div>`;
    h += '</div>';
    el.innerHTML = h; el.classList.add('on');
    el.querySelector('[data-x]').onclick = () => this.g.select(null);
    const dm = el.querySelector('[data-demolish]');
    if (dm) dm.onclick = () => { sim.demolish(b); this.g.select(null); };
  }
  hideInfo() { this.el('info').classList.remove('on'); }

  showRegion(rid) {
    const r = this.g.map.regionById[rid], cost = REGION_COST[r.key] ?? 5000, sim = this.g.sim;
    const isl = this.g.map.islandIds.has(rid);
    const el = this.el('info');
    el.innerHTML = `<div class="x" data-x>${ICONS.close}</div><div class="hd"><h3>${r.name}</h3><div class="sub">${isl ? 'One of the Princes\' Islands' : 'A district of the city'}</div></div><div class="bd">
      <div class="sub">${isl ? 'Olives grow only on the islands. The sea around them is rich in fish.' : 'Claim it to build here. Any people already living here join your city.'}</div><div class="rule"></div>
      <div class="row num">${ic('akce')} <b>${fmt(cost)}</b>&nbsp;akçe</div><div class="btns"><div class="btn gold" data-claim ${sim.s.akce < cost ? 'disabled' : ''}>Claim ${r.name}</div></div></div>`;
    el.classList.add('on');
    el.querySelector('[data-x]').onclick = () => { this.hideInfo(); this.g.setHighlight(0); };
    el.querySelector('[data-claim]').onclick = () => { if (sim.claim(r.key)) { this.hideInfo(); this.g.setHighlight(0); this.sfx('quest'); } else this.toast('Not enough akçe'); };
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
      <p>The ancient capital is half empty after the siege. Bring its people back: build homes around the Grand Bazaar, feed them, give them faith, and raise peasants into artisans and merchants.</p>
      <p class="small">One finger moves the map, pinch to zoom, twist to turn. Tap land across the water to claim it. Your city keeps living while you are away.</p>
      <div class="btns"><div class="btn" data-close>Begin</div></div>`), 400);
  }
  offline(rep) {
    const h = Math.floor(rep.seconds / 3600), m = Math.floor(rep.seconds % 3600 / 60);
    const da = rep.after.akce - rep.before.akce;
    let gains = `<div class="chip num money">${ic('akce')}${da >= 0 ? '+' : ''}${fmt(da)}</div>`;
    for (const g of GOOD_ORDER) { const d = rep.after.goods[g] - rep.before.goods[g]; if (Math.abs(d) >= 1) gains += `<div class="chip num">${ic(g)}${d > 0 ? '+' : ''}${Math.floor(d)}</div>`; }
    for (const t of TIERS) { const d = rep.after.pop[t.key] - rep.before.pop[t.key]; if (d) gains += `<div class="chip num">${ic(t.key)}${d > 0 ? '+' : ''}${d}</div>`; }
    this.modal(`<div class="kicker">${h ? h + ' H ' : ''}${m} MIN OF CITY LIFE</div><h2>While you were away</h2><div class="rule"></div><div class="gains">${gains}</div>
      ${rep.seconds >= 24 * 3600 ? '<p class="small">The chroniclers record up to 24 hours at a time.</p>' : ''}<div class="btns"><div class="btn" data-close>Continue</div></div>`);
  }
  menu() {
    const m = this.modal(`<div class="kicker">KONSTANTİNİYYE · ${this.g.sim.year}</div><h2>Golden Horn</h2><div class="rule"></div>
      <p class="small">Your city is saved on this device automatically.</p>
      <div class="btns"><div class="btn" data-close>Resume</div><div class="btn ghost" data-save>Save now</div></div>
      <div class="btns"><div class="btn red" data-reset>New game</div></div>`);
    m.querySelector('[data-save]').onclick = () => { this.g.save(); this.toast('Saved'); m.classList.remove('on'); };
    m.querySelector('[data-reset]').onclick = () => {
      if (m.dataset.confirm) { localStorage.removeItem('goldenhorn-save-v1'); this.g.save = () => { }; location.reload(); }
      else { m.dataset.confirm = 1; m.querySelector('[data-reset]').textContent = 'Tap again to erase your city'; }
    };
    delete m.dataset.confirm;
  }
  sfx(kind) {
    try {
      const ctx = this.ac || (this.ac = new (window.AudioContext || window.webkitAudioContext)());
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = kind === 'quest' ? 660 : 220;
      if (kind === 'quest') o.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      g.gain.setValueAtTime(0.08, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (kind === 'quest' ? 0.5 : 0.15));
      o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5);
    } catch (e) { }
  }
}
