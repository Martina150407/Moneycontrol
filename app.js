(function () {
'use strict';
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var fmt = MC.fmt;

/* ================= archiviazione locale (IndexedDB) ================= */
var S, ui = { tab: 'home', month: MC.monthKey(MC.todayISO()), search: { text: '', type: '', all: false }, ana: { mode: 'month', from: '', to: '', year: new Date().getFullYear(), cat: '' }, imp: null };
var saveTimer = null, storageOK = true;
function idb() { return new Promise(function (res, rej) { var r = indexedDB.open('moneycontrol', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
function loadState() {
  return idb().then(function (db) { return new Promise(function (res, rej) { var q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); })
    .catch(function () { try { return JSON.parse(localStorage.getItem('mc_state') || 'null'); } catch (e) { return null; } });
}
function persist() {
  var snap = JSON.parse(JSON.stringify(S));
  return idb().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(snap, 'state'); tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; }); })
    .catch(function () { try { localStorage.setItem('mc_state', JSON.stringify(snap)); } catch (e) { storageOK = false; toast('Impossibile salvare i dati su questo browser', true); } });
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 120); }
function flush() { clearTimeout(saveTimer); return persist(); }
document.addEventListener('visibilitychange', function () { if (document.hidden) { flush(); lockTime = Date.now(); } else maybeLock(); });
window.addEventListener('pagehide', function () { flush(); });

/* ================= utilità interfaccia ================= */
var EMO = { Stipendio: '💼', Bonus: '🎁', Straordinari: '⏱️', 'Bonifici ricevuti': '🏦', Vendite: '🏷️', Regali: '🎀', Rimborsi: '↩️', 'Altre entrate': '➕', Automobile: '🚗', Moto: '🏍️', Carburante: '⛽', Assicurazione: '🛡️', Manutenzione: '🔧', Alimentari: '🥖', Supermercato: '🛒', Ristoranti: '🍽️', Bar: '☕', Shopping: '🛍️', Abbigliamento: '👕', Casa: '🏠', 'Affitto e mutuo': '🔑', Bollette: '💡', Telefono: '📱', Abbonamenti: '🔁', Salute: '🩺', Farmacia: '💊', Viaggi: '✈️', Vacanze: '🏖️', Svago: '🎬', Altro: '📦' };
function emo(c) { return EMO[c] || '🏷️'; }
function toast(msg, err) { var t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, err ? 4200 : 2200); }
function G() { return MC.getGroup(S, S.activeGroup); }
function TX() { return MC.forGroup(S, S.activeGroup); }
function money(c, cls) { return '<span class="' + (cls || '') + '">' + fmt(c) + '</span>'; }
function signed(t) { return t.type === 'out' ? '<span class="out">-' + fmt(t.amount) + '</span>' : '<span class="in">+' + fmt(t.amount) + '</span>'; }
function applyTheme() { document.documentElement.setAttribute('data-theme', S.settings.theme || 'auto'); var d = S.settings.theme === 'dark' || (S.settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); var m = $('meta[name=theme-color]'); if (m) m.content = d ? '#0b1020' : '#2358d6'; }

var layer = function () { return $('#layer'); };
function openSheet(html, mount) {
  closeSheet();
  var o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = '<div class="sheet" role="dialog"><div class="grab"></div>' + html + '</div>';
  o.addEventListener('mousedown', function (e) { if (e.target === o) closeSheet(); });
  o.addEventListener('touchstart', function (e) { if (e.target === o) closeSheet(); }, { passive: true });
  layer().appendChild(o); if (mount) mount($('.sheet', o));
}
function closeSheet() { $$('.overlay', layer()).forEach(function (n) { n.remove(); }); }
function ask(msg, okLabel, danger) {
  return new Promise(function (resolve) {
    openSheet('<h2>' + esc(msg) + '</h2><div class="btnrow"><button class="btn sec" data-r="0">Annulla</button><button class="btn ' + (danger ? 'danger' : '') + '" data-r="1">' + esc(okLabel || 'Conferma') + '</button></div>', function (sh) {
      $$('button', sh).forEach(function (b) { b.onclick = function () { closeSheet(); resolve(b.dataset.r === '1'); }; });
    });
  });
}
function openScreen(title, html, mount, onBack) {
  closeScreen();
  var s = document.createElement('div'); s.className = 'screen'; s.id = 'screen';
  s.innerHTML = '<div class="bar"><button class="back" aria-label="Indietro">←</button><b>' + esc(title) + '</b></div><div class="body">' + html + '</div>';
  $('.back', s).onclick = function () { closeScreen(); if (onBack) onBack(); };
  layer().appendChild(s); if (mount) mount(s);
}
function closeScreen() { var s = $('#screen'); if (s) s.remove(); }

/* ================= grafici SVG ================= */
function donut(items, total) {
  var r = 46, C = 2 * Math.PI * r, off = 0, parts = '';
  var sum = items.reduce(function (a, x) { return a + x.total; }, 0) || 1;
  items.forEach(function (x, i) {
    var len = x.total / sum * C;
    parts += '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + MC.colorFor(i) + '" stroke-width="18" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 60 60)"/>';
    off += len;
  });
  return '<svg viewBox="0 0 120 120" role="img" aria-label="Grafico a torta delle spese"><circle cx="60" cy="60" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="18"/>' + parts + '<text x="60" y="57" text-anchor="middle" font-size="8" fill="var(--muted)">Totale</text><text x="60" y="70" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--text)">' + esc(fmt(total).replace(',00', '')) + '</text></svg>';
}
function niceMax(v) { if (v <= 0) return 100; var p = Math.pow(10, Math.floor(Math.log10(v))); var n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function short(c) { var v = c / 100; return v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace('.', ',') + 'k' : String(Math.round(v)); }
function barsChart(series, h) {
  h = h || 150; var W = 320, pl = 30, pb = 20, pt = 8, ih = h - pb - pt, iw = W - pl;
  var mx = niceMax(Math.max.apply(null, series.map(function (s) { return Math.max(s.income, s.expense); }).concat([1])));
  var gw = iw / series.length, bw = Math.min(16, gw / 3), o = '';
  [0, .5, 1].forEach(function (f) { var y = pt + ih * (1 - f); o += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)"/><text x="' + (pl - 4) + '" y="' + (y + 3) + '" text-anchor="end" font-size="8" fill="var(--muted)">' + short(mx * f) + '</text>'; });
  series.forEach(function (s, i) {
    var cx = pl + gw * i + gw / 2, hi = s.income / mx * ih, he = s.expense / mx * ih;
    o += '<rect x="' + (cx - bw - 1) + '" y="' + (pt + ih - hi) + '" width="' + bw + '" height="' + hi + '" rx="3" fill="var(--in)"/><rect x="' + (cx + 1) + '" y="' + (pt + ih - he) + '" width="' + bw + '" height="' + he + '" rx="3" fill="var(--out)"/><text x="' + cx + '" y="' + (h - 5) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + esc(s.label) + '</text>';
  });
  return '<svg viewBox="0 0 ' + W + ' ' + h + '" role="img" aria-label="Entrate e uscite per mese">' + o + '</svg><div class="legend"><span><i class="sw" style="background:var(--in)"></i>Entrate</span><span><i class="sw" style="background:var(--out)"></i>Uscite</span></div>';
}
function lineChart(pts, h) {
  h = h || 150; var W = 320, pl = 36, pb = 20, pt = 10, ih = h - pb - pt, iw = W - pl - 8;
  var vals = pts.map(function (p) { return p.v; }), mn = Math.min.apply(null, vals.concat([0])), mx = Math.max.apply(null, vals.concat([1]));
  if (mx === mn) mx = mn + 100;
  var X = function (i) { return pl + (pts.length === 1 ? iw / 2 : iw * i / (pts.length - 1)); }, Y = function (v) { return pt + ih * (1 - (v - mn) / (mx - mn)); };
  var o = '';
  [0, .5, 1].forEach(function (f) { var v = mn + (mx - mn) * f, y = Y(v); o += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)"/><text x="' + (pl - 4) + '" y="' + (y + 3) + '" text-anchor="end" font-size="8" fill="var(--muted)">' + (v < 0 ? '-' : '') + short(Math.abs(v)) + '</text>'; });
  var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
  o += '<path d="' + d + ' L' + X(pts.length - 1).toFixed(1) + ' ' + Y(mn).toFixed(1) + ' L' + X(0).toFixed(1) + ' ' + Y(mn).toFixed(1) + ' Z" fill="var(--brand)" opacity=".12"/><path d="' + d + '" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>';
  pts.forEach(function (p, i) { o += '<circle cx="' + X(i) + '" cy="' + Y(p.v) + '" r="2.8" fill="var(--brand)"/><text x="' + X(i) + '" y="' + (h - 5) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + esc(p.label) + '</text>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + h + '" role="img" aria-label="Evoluzione del saldo">' + o + '</svg>';
}

/* ================= struttura principale ================= */
var TABS = [['home', 'Home', '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'], ['txs', 'Movimenti', '<path d="M4 6h16M4 12h16M4 18h10"/>'], ['ana', 'Analisi', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'], ['bud', 'Budget', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'], ['more', 'Altro', '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>']];
function renderChrome() {
  var g = G(), bal = MC.currentBalance(g, TX(), MC.todayISO());
  $('#top').innerHTML = '<button class="grp" data-act="groups" aria-label="Cambia gruppo"><span class="dot">' + esc(g.name.charAt(0).toUpperCase()) + '</span><span style="min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(g.name) + '</span><small>Gruppo · ' + esc(fmt(bal)) + '</small></span><span class="caret">▾</span></button>';
  $('#tabs .in').innerHTML = TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (ui.tab === t[0] ? 'on' : '') + '" aria-label="' + t[1] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + t[2] + '</svg>' + t[1] + '</button>'; }).join('');
}
function render() {
  if (!S) return;
  var sd = G().startDay || 1;
  if (MC.getStartDay() !== sd) { MC.setStartDay(sd); ui.month = MC.monthKey(MC.todayISO()); }
  renderChrome();
  var f = { home: vHome, txs: vTxs, ana: vAna, bud: vBud, more: vMore }[ui.tab];
  $('#main').innerHTML = f();
  $('#fab').classList.toggle('hidden', ui.tab === 'more' || ui.tab === 'bud');
  var af = document.activeElement; if (af && af.dataset && af.dataset.keep) af.focus();
}
function monthNav() { return '<div class="monthnav"><button data-act="prevm" aria-label="Mese precedente">‹</button><b style="text-align:center">' + esc(MC.periodLabel(ui.month)) + '</b><button data-act="nextm" aria-label="Mese successivo">›</button></div>'; }
function delta(d, goodWhenUp) {
  if (d.pct == null && d.abs === 0) return '<span class="sub">invariato</span>';
  var up = d.abs > 0, good = goodWhenUp ? up : !up, arrow = up ? '▲' : '▼';
  if (d.abs === 0) return '<span class="sub">invariato</span>';
  return '<span class="' + (good ? 'down' : 'up') + '" style="font-size:12px;font-weight:600">' + arrow + ' ' + (d.pct == null ? fmt(Math.abs(d.abs)) : String(Math.abs(d.pct)).replace('.', ',') + '%') + '</span> <span class="sub">vs mese prec.</span>';
}
function txItem(t) {
  var sub = [MC.fmtDate(t.date)]; if (t.method) sub.push(t.method); if (t.refund) sub.push('rimborso');
  return '<button class="item" data-act="edit" data-id="' + t.id + '"><span class="ic">' + emo(t.category) + '</span><span class="mid"><b>' + esc(t.description || t.category) + '</b><span class="sub">' + esc(t.category) + ' · ' + esc(sub.join(' · ')) + '</span></span><span class="amt">' + signed(t) + '</span></button>';
}

/* ================= riepilogo cumulativo da inizio anno ================= */
function ytdCard(tx, key, yearNav) {
  var yt = MC.ytd(tx, key), yr = key.slice(0, 4), a0 = MC.monthShort(yr + '-01'), a1 = MC.monthShort(key);
  var rng = (a0 === a1 ? a0 : a0 + ' – ' + a1) + ' ' + yr;
  return '<div class="card" data-t="ytd-card"><h3>Da inizio anno · ' + rng + '</h3>' +
    '<div class="row2"><div><div class="k">Guadagni complessivi</div><b class="in" data-t="ytd-income">' + fmt(yt.income) + '</b></div><div><div class="k">Spese complessive</div><b class="out" data-t="ytd-expense">' + fmt(yt.expense) + '</b></div><div><div class="k">Differenza</div><b class="' + (yt.saving < 0 ? 'out' : 'in') + '" data-t="ytd-diff">' + fmt(yt.saving) + '</b></div></div>' +
    '<div class="hint" style="margin:8px 0 0">Risparmio da inizio anno: <b data-t="ytd-pct">' + MC.fmtPct(yt.savingPct) + '</b> · si aggiorna da solo a ogni movimento.</div>' +
    (yearNav ? '<div class="btnrow" style="margin-top:8px"><button class="chip" data-act="prevyr">‹ ' + (+yr - 1) + '</button><button class="chip" data-act="nextyr">' + (+yr + 1) + ' ›</button></div>' : '') + '</div>';
}

/* ================= HOME ================= */
function vHome() {
  var g = G(), tx = TX(), key = ui.month, today = MC.todayISO();
  var m = MC.monthSummary(tx, key), prev = MC.monthSummary(tx, MC.addMonths(key, -1)), cmp = MC.compare(m, prev);
  var end = MC.monthRange(key)[1], bal = MC.balanceFor(g, tx, key), carry = g.carry === true;
  var isCur = today >= MC.monthRange(key)[0] && today <= end, days = isCur ? MC.daysBetween(MC.monthRange(key)[0], today) : MC.daysBetween(MC.monthRange(key)[0], end);
  var h = monthNav();
  var budget = MC.getBudget(S, g.id);
  var al = MC.alerts(tx, budget, key, today);
  if (tx.length > 15 && (!S.settings.lastBackup || Date.now() - S.settings.lastBackup > 30 * 864e5)) al.push({ level: 'info', text: 'Non fai un backup da più di 30 giorni. Vai su Altro → Backup.' });
  h += al.map(function (a) { return '<div class="alert ' + a.level + '" role="alert"><span>' + (a.level === 'danger' ? '⛔' : a.level === 'warn' ? '⚠️' : 'ℹ️') + '</span><span>' + esc(a.text) + '</span></div>'; }).join('');
  h += '<div class="hero"><div class="lbl">Saldo disponibile</div><div class="big" data-t="balance">' + fmt(bal) + '</div><div class="row"><div class="mini"><span>Entrate</span><b data-t="income">' + fmt(m.income) + '</b></div><div class="mini"><span>Uscite</span><b data-t="expense">' + fmt(m.expense) + '</b></div></div><div class="sub" style="color:#fff;opacity:.8;margin-top:8px">' + (carry ? 'Saldo iniziale ' + fmt(g.initial) + ' + entrate − uscite fino al ' + MC.fmtDate(end) : 'Parte da ' + fmt(g.initial) + ' a inizio mese + entrate − uscite del mese · ogni mese riparte da zero') + '</div></div>';
  h += '<div class="grid2"><div class="card"><div class="k">Risparmio del mese</div><div class="v ' + (m.saving < 0 ? 'out' : 'in') + '" data-t="saving">' + fmt(m.saving) + '</div>' + delta(cmp.saving, true) + '</div>';
  h += '<div class="card"><div class="k">% di risparmio</div><div class="v" data-t="pct">' + MC.fmtPct(m.savingPct) + '</div><span class="sub">' + (m.income ? 'sulle entrate' : 'nessuna entrata nel mese') + '</span></div>';
  h += '<div class="card"><div class="k">Uscite vs mese prec.</div><div class="v" style="font-size:16px">' + fmt(m.expense) + '</div>' + delta(cmp.expense, false) + '</div>';
  h += '<div class="card"><div class="k">Spesa media al giorno</div><div class="v" data-t="avg">' + fmt(MC.avgDaily(m.expense, days)) + '</div><span class="sub">su ' + days + ' giorni</span></div></div>';
  h += ytdCard(tx, key, true);
  var f = isCur ? MC.forecast(tx, g.initial, today, key, carry) : null;
  if (f) h += '<div class="card"><h3>Previsione fine mese <span class="badge w">STIMA</span></h3><div class="row2"><div><div class="k">Spesa prevista</div><b>' + fmt(f.projectedExpense) + '</b></div><div><div class="k">Saldo previsto</div><b>' + fmt(f.projectedBalance) + '</b></div><div><div class="k">Risparmio previsto</div><b>' + fmt(f.projectedSaving) + '</b></div></div><div class="hint">Stima basata sulla tua spesa media dei primi ' + f.elapsed + ' giorni' + (f.reliable ? '' : ' (pochi dati: poco affidabile)') + '. Non tiene conto di spese fisse future.</div></div>';
  var series = MC.monthlySeries(tx, key, 6).map(function (s) { return { label: MC.monthShort(s.key), income: s.income, expense: s.expense }; });
  h += '<div class="card chartwrap"><h3>Entrate e uscite</h3>' + barsChart(series) + '</div>';
  var cats = MC.byCategory(tx, MC.monthRange(key)[0], end, 'out');
  if (cats.items.length) h += '<div class="card"><h3>Dove vanno i soldi</h3><div class="donutbox">' + donut(cats.items.slice(0, 8), cats.total) + '<div class="legend">' + cats.items.slice(0, 5).map(function (x, i) { return '<span><i class="sw" style="background:' + MC.colorFor(i) + '"></i>' + esc(x.category) + ' ' + String(x.pct).replace('.', ',') + '%</span>'; }).join('') + '</div></div></div>';
  var recent = MC.searchTxs(tx, { from: MC.monthRange(key)[0], to: end }).slice(0, 5);
  h += '<div class="card"><h3>Ultimi movimenti</h3>' + (recent.length ? '<div class="list">' + recent.map(txItem).join('') + '</div>' : '<div class="empty"><div class="big">🧾</div>Nessun movimento in questo mese.<br>Tocca + per aggiungerne uno.</div>') + '</div>';
  return h;
}

/* ================= MOVIMENTI ================= */
function filteredTxs() {
  var q = { text: ui.search.text, type: ui.search.type || undefined };
  if (!ui.search.all) { var r = MC.monthRange(ui.month); q.from = r[0]; q.to = r[1]; }
  if (ui.search.cat) q.category = ui.search.cat;
  return MC.searchTxs(TX(), q);
}
function vTxs() {
  var list = filteredTxs(), h = '';
  h += '<input class="search" id="q" data-keep="1" placeholder="Cerca per descrizione, categoria, importo…" value="' + esc(ui.search.text) + '" aria-label="Cerca">';
  h += '<div class="chips" style="margin-top:10px">' + [['', 'Tutti'], ['out', 'Uscite'], ['in', 'Entrate']].map(function (c) { return '<button class="chip ' + (ui.search.type === c[0] ? 'on' : '') + '" data-act="ftype" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '<button class="chip ' + (ui.search.all ? 'on' : '') + '" data-act="fall">Tutto lo storico</button>' + (ui.search.cat ? '<button class="chip on" data-act="fcat">✕ ' + esc(ui.search.cat) + '</button>' : '') + '</div>';
  if (!ui.search.all) h += monthNav();
  var s = MC.summarize(list);
  h += '<div class="sub" style="margin:0 2px 6px">' + list.length + ' movimenti · entrate <b class="in">' + fmt(s.income) + '</b> · uscite <b class="out">' + fmt(s.expense) + '</b></div>';
  if (!list.length) return h + '<div class="empty"><div class="big">🔍</div>Nessun movimento trovato.</div>';
  var cur = '', out = '';
  list.slice(0, 400).forEach(function (t) { if (t.date !== cur) { cur = t.date; out += '<div class="dayh">' + MC.fmtDate(t.date) + '</div>'; } out += txItem(t); });
  return h + '<div class="card list" style="padding:4px 14px">' + out + '</div>' + (list.length > 400 ? '<div class="hint">Mostrati i primi 400. Affina la ricerca.</div>' : '');
}

/* ================= ANALISI ================= */
function anaRange() {
  var a = ui.ana, k = ui.month;
  if (a.mode === 'year') return [MC.monthRange(a.year + '-01')[0], MC.monthRange(a.year + '-12')[1]];
  if (a.mode === 'range') return [a.from || MC.monthRange(k)[0], a.to || MC.todayISO()];
  return MC.monthRange(k);
}
function vAna() {
  var tx = TX(), a = ui.ana, g = G(), h = '';
  h += '<div class="seg" role="tablist">' + [['month', 'Mese'], ['year', 'Anno'], ['range', 'Intervallo']].map(function (m) { return '<button class="' + (a.mode === m[0] ? 'on' : '') + '" data-act="amode" data-v="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div>';
  if (a.mode === 'month') h += monthNav();
  if (a.mode === 'year') h += '<div class="monthnav"><button data-act="prevy">‹</button><b>' + a.year + '</b><button data-act="nexty">›</button></div>';
  var r = anaRange();
  if (a.mode === 'range') h += '<div class="row2"><label class="field"><span>Dal</span><input type="date" id="rfrom" value="' + r[0] + '"></label><label class="field"><span>Al</span><input type="date" id="rto" value="' + r[1] + '"></label></div>';
  if (r[0] > r[1]) return h + '<div class="alert warn">La data iniziale è dopo quella finale.</div>';
  var s = MC.summarize(tx, r[0], r[1]), tdy = MC.todayISO(), days = MC.daysBetween(r[0], (tdy >= r[0] && tdy < r[1]) ? tdy : r[1]);
  h += '<div class="grid2"><div class="card"><div class="k">Entrate</div><div class="v in">' + fmt(s.income) + '</div></div><div class="card"><div class="k">Uscite</div><div class="v out">' + fmt(s.expense) + '</div></div><div class="card"><div class="k">Risparmio</div><div class="v ' + (s.saving < 0 ? 'out' : 'in') + '">' + fmt(s.saving) + '</div><span class="sub">' + MC.fmtPct(s.savingPct) + '</span></div><div class="card"><div class="k">Media giornaliera</div><div class="v">' + fmt(MC.avgDaily(s.expense, days)) + '</div><span class="sub">su ' + days + ' giorni</span></div></div>';
  var cats = MC.byCategory(tx, r[0], r[1], 'out');
  if (!cats.items.length) h += '<div class="card"><div class="empty"><div class="big">📊</div>Nessuna spesa nel periodo.</div></div>';
  else {
    h += '<div class="card"><h3>Spese per categoria</h3><div class="donutbox">' + donut(cats.items.slice(0, 10), cats.total) + '<div class="legend">' + cats.items.slice(0, 6).map(function (x, i) { return '<span><i class="sw" style="background:' + MC.colorFor(i) + '"></i>' + esc(x.category) + '</span>'; }).join('') + '</div></div></div>';
    var mx = cats.items[0].total;
    h += '<div class="card"><h3>Classifica (tocca per i dettagli)</h3>' + cats.items.map(function (x, i) { return '<button class="catrow" data-act="catdet" data-c="' + esc(x.category) + '"><div class="top"><span><i class="sw" style="background:' + MC.colorFor(i) + '"></i>' + (i + 1) + '. ' + emo(x.category) + ' ' + esc(x.category) + '</span><b>' + fmt(x.total) + ' <span class="sub">' + String(x.pct).replace('.', ',') + '%</span></b></div><div class="bar-h"><i style="width:' + Math.max(2, Math.round(x.total / mx * 100)) + '%;background:' + MC.colorFor(i) + '"></i></div></button>'; }).join('') + '</div>';
    var bars = cats.items.slice(0, 8).map(function (x) { return { label: x.category.slice(0, 5), income: 0, expense: x.total }; });
    h += '<div class="card chartwrap"><h3>Grafico a barre</h3>' + barsChart(bars).replace(/<div class="legend">.*<\/div>/, '') + '</div>';
  }
  if (a.mode === 'month') {
    h += ytdCard(tx, ui.month, false);
    var ser = MC.monthlySeries(tx, ui.month, 6);
    h += '<div class="card"><h3>Confronto tra mesi</h3><table class="t"><tr><th>Mese</th><th>Entrate</th><th>Uscite</th><th>Risparmio</th></tr>' + ser.slice().reverse().map(function (x) { return '<tr><td>' + MC.monthShort(x.key) + ' ' + x.key.slice(2, 4) + '</td><td class="in">' + fmt(x.income) + '</td><td class="out">' + fmt(x.expense) + '</td><td class="' + (x.saving < 0 ? 'out' : '') + '">' + fmt(x.saving) + '</td></tr>'; }).join('') + '</table></div>';
    var pc = MC.byCategory(tx, MC.monthRange(MC.addMonths(ui.month, -1))[0], MC.monthRange(MC.addMonths(ui.month, -1))[1], 'out').items, pm = {}; pc.forEach(function (x) { pm[x.category] = x.total; });
    if (cats.items.length) h += '<div class="card"><h3>Categorie vs mese precedente</h3><table class="t"><tr><th>Categoria</th><th>Questo</th><th>Prec.</th></tr>' + cats.items.slice(0, 8).map(function (x) { return '<tr><td>' + esc(x.category) + '</td><td>' + fmt(x.total) + '</td><td class="muted">' + fmt(pm[x.category] || 0) + '</td></tr>'; }).join('') + '</table></div>';
  }
  if (a.mode === 'year') {
    var y = MC.yearStats(tx, g.initial, a.year, g.carry === true);
    h += '<div class="card chartwrap"><h3>Evoluzione del saldo</h3>' + lineChart(y.months.map(function (m) { return { label: MC.monthShort(m.key), v: m.balance }; })) + '</div>';
    h += '<div class="card"><h3>Riepilogo annuale</h3><div class="set" style="padding-top:0"><div class="mid">Mese con maggiore risparmio<small>' + (y.bestMonth ? MC.monthLabel(y.bestMonth.key) + ' · ' + fmt(y.bestMonth.saving) : 'n/d') + '</small></div></div><div class="set"><div class="mid">Mese con maggiori spese<small>' + (y.worstMonth ? MC.monthLabel(y.worstMonth.key) + ' · ' + fmt(y.worstMonth.expense) : 'n/d') + '</small></div></div><div class="set"><div class="mid">Categoria con più spese<small>' + (y.topCategory ? esc(y.topCategory.category) + ' · ' + fmt(y.topCategory.total) : 'n/d') + '</small></div></div></div>';
    var tk = MC.monthKey(MC.todayISO()), up = a.year === +tk.slice(0, 4) ? +tk.slice(5, 7) : 12, cs = MC.cumulativeSeries(tx, a.year, up);
    h += '<div class="card chartwrap"><h3>Progressivo da inizio anno</h3>' + lineChart(cs.map(function (x) { return { label: MC.monthShort(x.key), v: x.cumDiff }; })) + '<div class="hint" style="margin:4px 0 0">Differenza complessiva (guadagni − spese) accumulata mese dopo mese.</div></div>';
    h += '<div class="card"><h3>Totali cumulati ' + a.year + '</h3><table class="t" data-t="cum-table"><tr><th>Fino a</th><th>Guadagni</th><th>Spese</th><th>Differenza</th></tr>' + cs.map(function (x) { return '<tr><td>' + MC.monthShort(x.key) + '</td><td class="in">' + fmt(x.cumIncome) + '</td><td class="out">' + fmt(x.cumExpense) + '</td><td class="' + (x.cumDiff < 0 ? 'out' : '') + '">' + fmt(x.cumDiff) + '</td></tr>'; }).join('') + '</table></div>';
    h += '<div class="card"><h3>Mese per mese</h3><table class="t"><tr><th>Mese</th><th>Entrate</th><th>Uscite</th><th>Risp.</th></tr>' + y.months.map(function (m) { return '<tr><td>' + MC.monthShort(m.key) + '</td><td class="in">' + fmt(m.income) + '</td><td class="out">' + fmt(m.expense) + '</td><td>' + fmt(m.saving) + '</td></tr>'; }).join('') + '<tr><td><b>Totale</b></td><td class="in"><b>' + fmt(y.income) + '</b></td><td class="out"><b>' + fmt(y.expense) + '</b></td><td><b>' + fmt(y.saving) + '</b></td></tr></table></div>';
  }
  var det = MC.searchTxs(tx, { from: r[0], to: r[1], type: 'out' });
  h += '<div class="card"><h3>Elenco delle spese <span class="sub">(' + det.length + ')</span></h3>' + (det.length ? '<div class="list">' + det.slice(0, 60).map(txItem).join('') + '</div>' + (det.length > 60 ? '<div class="hint">Mostrate le prime 60. Usa la scheda Movimenti per vederle tutte.</div>' : '') : '<div class="empty">Nessuna spesa.</div>') + '</div>';
  return h;
}

/* ================= BUDGET ================= */
function prog(spent, lim) { var p = lim > 0 ? spent / lim : 0, cl = p > 1 ? 'danger' : p >= .8 ? 'warn' : ''; return '<div class="bar-h"><i class="' + cl + '" style="width:' + Math.min(100, Math.round(p * 100)) + '%"></i></div>'; }
function vBud() {
  var g = G(), b = MC.getBudget(S, g.id), tx = TX(), key = ui.month, r = MC.monthRange(key), m = MC.summarize(tx, r[0], r[1]);
  var cats = MC.byCategory(tx, r[0], r[1], 'out').items, spent = {}; cats.forEach(function (x) { spent[x.category] = x.total; });
  var h = monthNav();
  h += '<div class="card"><h3>Budget mensile generale</h3>';
  if (b.monthly > 0) h += '<div style="display:flex;justify-content:space-between;margin-bottom:6px"><b>' + fmt(m.expense) + '</b><span class="muted">su ' + fmt(b.monthly) + '</span></div>' + prog(m.expense, b.monthly) + '<div class="sub" style="margin-top:6px">' + (m.expense > b.monthly ? 'Superato di ' + fmt(m.expense - b.monthly) : 'Restano ' + fmt(b.monthly - m.expense)) + '</div>';
  else h += '<div class="muted">Nessun budget impostato.</div>';
  h += '<button class="btn sec" data-act="setbud">' + (b.monthly > 0 ? 'Modifica' : 'Imposta') + ' budget mensile</button></div>';
  h += '<div class="card"><h3>Budget per categoria</h3>';
  var keys = Object.keys(b.categories || {}).filter(function (c) { return b.categories[c] > 0; });
  h += keys.length ? keys.map(function (c) { var lim = b.categories[c], sp = spent[c] || 0; return '<button class="catrow" data-act="setcatbud" data-c="' + esc(c) + '"><div class="top"><span>' + emo(c) + ' ' + esc(c) + '</span><span><b>' + fmt(sp) + '</b> <span class="muted">/ ' + fmt(lim) + '</span></span></div>' + prog(sp, lim) + '</button>'; }).join('') : '<div class="muted">Nessun budget per categoria.</div>';
  h += '<button class="btn sec" data-act="addcatbud">+ Budget per categoria</button></div>';
  var yr = +key.slice(0, 4), gp = MC.savingGoalProgress(tx, b, key, yr, MC.todayISO());
  h += '<div class="card"><h3>Obiettivi di risparmio</h3><div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between"><span>Mensile</span><span><b class="' + (gp.monthSaved < 0 ? 'out' : '') + '">' + fmt(gp.monthSaved) + '</b> <span class="muted">/ ' + (b.saveMonth ? fmt(b.saveMonth) : 'non impostato') + '</span></span></div>' + (b.saveMonth ? prog(Math.max(0, gp.monthSaved), b.saveMonth).replace('warn', '').replace('danger', '') : '') + '</div><div><div style="display:flex;justify-content:space-between"><span>Annuale ' + yr + '</span><span><b class="' + (gp.yearSaved < 0 ? 'out' : '') + '">' + fmt(gp.yearSaved) + '</b> <span class="muted">/ ' + (b.saveYear ? fmt(b.saveYear) : 'non impostato') + '</span></span></div>' + (b.saveYear ? prog(Math.max(0, gp.yearSaved), b.saveYear).replace('warn', '').replace('danger', '') : '') + '</div><button class="btn sec" data-act="setgoals">Imposta obiettivi</button></div>';
  h += '<div class="hint">Gli avvisi compaiono nella Home quando superi l\'80% o il 100% di un budget, quando spendi molto più dei mesi precedenti o risparmi meno dell\'obiettivo.</div>';
  return h;
}

/* ================= ALTRO ================= */
function vMore() {
  var s = S.settings, h = '';
  h += '<div class="card" style="padding:4px 14px"><button class="set" data-act="groups"><span class="ic">🗂️</span><span class="mid"><b>Gruppi finanziari</b><small>Crea, rinomina, elimina (' + S.groups.length + ')</small></span>›</button><button class="set" data-act="import"><span class="ic">📥</span><span class="mid"><b>Importa estratto conto</b><small>CSV, Excel, PDF</small></span>›</button><button class="set" data-act="cats"><span class="ic">🏷️</span><span class="mid"><b>Categorie</b><small>Aggiungi o elimina categorie personalizzate</small></span>›</button><button class="set" data-act="months"><span class="ic">📅</span><span class="mid"><b>Mesi e saldo</b><small>' + ((G().startDay || 1) === 1 ? 'Il mese parte dal 1°' : 'Il mese parte il ' + G().startDay) + ' · ' + (G().carry === true ? 'il saldo continua' : 'ogni mese riparte da 0') + '</small></span>›</button><button class="set" data-act="initbal"><span class="ic">🏁</span><span class="mid"><b>' + (G().carry !== true ? 'Saldo di partenza di ogni mese' : 'Saldo iniziale del gruppo') + '</b><small>' + esc(G().name) + ': ' + fmt(G().initial) + '</small></span>›</button></div>';
  h += '<div class="card" style="padding:4px 14px"><button class="set" data-act="backup"><span class="ic">💾</span><span class="mid"><b>Backup e ripristino</b><small>' + (s.lastBackup ? 'Ultimo backup: ' + new Date(s.lastBackup).toLocaleDateString('it-IT') : 'Nessun backup ancora') + '</small></span>›</button><button class="set" data-act="exportcsv"><span class="ic">📄</span><span class="mid"><b>Esporta CSV</b><small>Movimenti del gruppo ' + esc(G().name) + '</small></span>›</button></div>';
  h += '<div class="card" style="padding:4px 14px"><button class="set" data-act="security"><span class="ic">🔒</span><span class="mid"><b>Sicurezza</b><small>' + (s.pinHash ? 'PIN attivo' + (s.bioId ? ' + impronta' : '') : 'Nessuna protezione') + '</small></span>›</button><button class="set" data-act="theme"><span class="ic">🌓</span><span class="mid"><b>Aspetto</b><small>' + ({ auto: 'Automatico', light: 'Chiaro', dark: 'Scuro' }[s.theme || 'auto']) + '</small></span>›</button>' + (deferredInstall ? '<button class="set" data-act="install"><span class="ic">📲</span><span class="mid"><b>Installa app</b><small>Aggiungi alla schermata Home</small></span>›</button>' : '') + '</div>';
  h += '<div class="hint" style="text-align:center">MoneyControl AI · tutti i dati restano su questo dispositivo · ' + S.txs.length + ' movimenti in ' + S.groups.length + ' gruppi<br>' + (persisted === true ? 'Archiviazione protetta dal browser ✓' : 'Fai backup regolari: cancellare i dati del browser cancella anche l\'app.') + '</div>';
  return h;
}

/* ================= MOVIMENTO: aggiungi / modifica ================= */
function openTx(id) {
  var edit = id ? MC.findTx(S, id) : null, today = MC.todayISO(), r = MC.monthRange(ui.month);
  var f = edit ? { type: edit.type, amount: MC.centsToInput(edit.amount), date: edit.date, category: edit.category, description: edit.description, note: edit.note, method: edit.method, refund: edit.refund }
    : { type: 'out', amount: '', date: (today >= r[0] && today <= r[1]) ? today : r[0], category: 'Altro', description: '', note: '', method: 'Carta', refund: false };
  function cats() { return (f.type === 'out' || f.refund) ? S.categories.out : S.categories.in; }
  function draw() {
    if (cats().indexOf(f.category) === -1) f.category = f.type === 'in' && !f.refund ? 'Altre entrate' : 'Altro';
    openSheet('<h2>' + (edit ? 'Modifica movimento' : 'Nuovo movimento') + '</h2><form id="tf" novalidate><div class="seg"><button type="button" data-ty="out" class="out ' + (f.type === 'out' ? 'on' : '') + '">Uscita</button><button type="button" data-ty="in" class="in ' + (f.type === 'in' ? 'on' : '') + '">Entrata</button></div>' +
      '<label class="field"><span>Importo (€)</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(f.amount) + '" style="font-size:24px;font-weight:700"></label>' +
      '<div class="row2"><label class="field"><span>Data</span><input type="date" name="date" value="' + f.date + '"></label><label class="field"><span>Categoria</span><select name="category">' + cats().map(function (c) { return '<option ' + (c === f.category ? 'selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="field"><span>Descrizione' + (f.type === 'in' ? ' (facoltativa)' : '') + '</span><input name="description" value="' + esc(f.description) + '" autocomplete="off"></label>' +
      (f.type === 'out' ? '<label class="field"><span>Metodo di pagamento</span><select name="method">' + MC.METHODS.map(function (m) { return '<option ' + (m === f.method ? 'selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' : '<label class="field" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="refund" ' + (f.refund ? 'checked' : '') + ' style="width:22px;height:22px"><span style="margin:0;font-size:14px;color:var(--text)">È il rimborso di una spesa (riduce la spesa della categoria)</span></label>') +
      '<label class="field"><span>Nota (facoltativa)</span><textarea name="note" rows="2">' + esc(f.note) + '</textarea></label>' +
      '<button class="btn" type="submit">Salva</button>' + (edit ? '<button class="btn danger" type="button" id="del">Elimina</button>' : '') + '</form>', function (sh) {
      var form = $('#tf', sh);
      function read() { var d = new FormData(form); f.amount = d.get('amount') || ''; f.date = d.get('date') || f.date; f.category = d.get('category') || f.category; f.description = d.get('description') || ''; f.note = d.get('note') || ''; if (f.type === 'out') f.method = d.get('method') || ''; else f.refund = !!form.elements.refund && form.elements.refund.checked; }
      $$('[data-ty]', sh).forEach(function (b) { b.onclick = function () { read(); f.type = b.dataset.ty; if (f.type === 'out') f.refund = false; draw(); }; });
      if (form.elements.refund) form.elements.refund.onchange = function () { read(); draw(); };
      form.onsubmit = function (e) {
        e.preventDefault(); read();
        var c = MC.parseAmount(f.amount);
        if (c == null || c === 0) return toast('Inserisci un importo valido', true);
        try {
          var data = { groupId: S.activeGroup, type: f.type, amount: Math.abs(c), date: f.date, category: f.category, description: f.description, note: f.note, method: f.method, refund: f.type === 'in' && f.refund };
          if (edit) MC.updateTx(S, edit.id, data); else MC.addTx(S, data);
          save(); closeSheet(); render(); toast('Salvato');
        } catch (err) { toast(err.message, true); }
      };
      var del = $('#del', sh); if (del) del.onclick = function () { ask('Eliminare questo movimento?', 'Elimina', true).then(function (ok) { if (ok) { MC.deleteTx(S, edit.id); save(); render(); toast('Eliminato'); } else openTx(id); }); };
      if (!edit && !f.amount) { var ai = form.elements.amount; setTimeout(function () { ai.focus(); }, 60); }
    });
  }
  draw();
}

/* ================= gruppi ================= */
function openGroups(manage) {
  var rows = S.groups.map(function (g) {
    var bal = MC.currentBalance(g, MC.forGroup(S, g.id), MC.todayISO());
    return '<div class="set"><button data-pick="' + g.id + '" style="all:unset;display:flex;align-items:center;gap:12px;flex:1;cursor:pointer"><span class="dot">' + esc(g.name.charAt(0).toUpperCase()) + '</span><span class="mid"><b>' + esc(g.name) + (g.archived ? ' <span class="badge w">archivio</span>' : '') + (g.id === S.activeGroup ? ' <span class="badge">attivo</span>' : '') + '</b><small>' + fmt(bal) + ' · ' + MC.forGroup(S, g.id).length + ' movimenti</small></span></button><button class="chip" data-edit="' + g.id + '">Gestisci</button></div>';
  }).join('');
  openSheet('<h2>I tuoi gruppi</h2>' + rows + '<button class="btn" id="newg">+ Nuovo gruppo</button>', function (sh) {
    $$('[data-pick]', sh).forEach(function (b) { b.onclick = function () { S.activeGroup = b.dataset.pick; save(); closeSheet(); render(); }; });
    $$('[data-edit]', sh).forEach(function (b) { b.onclick = function () { manageGroup(b.dataset.edit); }; });
    $('#newg', sh).onclick = newGroup;
  });
}
function newGroup() {
  openSheet('<h2>Nuovo gruppo</h2><form id="gf"><label class="field"><span>Nome (es. Attività, Vacanze, Risparmi)</span><input name="n" autocomplete="off"></label><label class="field"><span>Saldo iniziale (€, facoltativo)</span><input name="i" inputmode="decimal" placeholder="0,00"></label><button class="btn" type="submit">Crea gruppo</button></form>', function (sh) {
    $('#gf', sh).onsubmit = function (e) {
      e.preventDefault();
      try { var init = MC.parseAmount(this.i.value); var g = MC.addGroup(S, this.n.value, init == null ? 0 : init); S.activeGroup = g.id; save(); closeSheet(); render(); toast('Gruppo creato'); } catch (er) { toast(er.message, true); }
    };
    setTimeout(function () { $('input', sh).focus(); }, 60);
  });
}
function manageGroup(id) {
  var g = MC.getGroup(S, id);
  openSheet('<h2>' + esc(g.name) + '</h2><form id="gf"><label class="field"><span>Nome</span><input name="n" value="' + esc(g.name) + '"></label><label class="field"><span>Saldo iniziale (€)</span><input name="i" inputmode="decimal" value="' + MC.centsToInput(g.initial) + '"></label><button class="btn" type="submit">Salva</button><button class="btn danger" type="button" id="dg">Elimina gruppo</button></form><div class="hint">Eliminando un gruppo si cancellano anche tutti i suoi movimenti e budget.</div>', function (sh) {
    $('#gf', sh).onsubmit = function (e) {
      e.preventDefault();
      try { var init = MC.parseAmount(this.i.value); MC.renameGroup(S, id, this.n.value); MC.setInitial(S, id, init == null ? g.initial : init); save(); closeSheet(); render(); toast('Salvato'); } catch (er) { toast(er.message, true); }
    };
    $('#dg', sh).onclick = function () {
      if (S.groups.length <= 1) return toast('Deve esistere almeno un gruppo', true);
      var n = MC.forGroup(S, id).length;
      ask('Eliminare "' + g.name + '" e i suoi ' + n + ' movimenti? Non si può annullare.', 'Elimina', true).then(function (ok) { if (ok) { MC.deleteGroup(S, id); save(); render(); toast('Gruppo eliminato'); } else manageGroup(id); });
    };
  });
}

/* ================= categorie, budget, saldo ================= */
function openCats() {
  var base = { in: MC.IN_CATS, out: MC.OUT_CATS };
  function draw() {
    var h = '<h2>Categorie</h2>';
    [['out', 'Spese'], ['in', 'Entrate']].forEach(function (t) {
      h += '<div class="dayh">' + t[1] + '</div><div class="chips" style="flex-wrap:wrap;overflow:visible">' + S.categories[t[0]].map(function (c) { var custom = base[t[0]].indexOf(c) === -1; return '<span class="chip">' + emo(c) + ' ' + esc(c) + (custom ? ' <a href="#" data-rm="' + t[0] + '|' + esc(c) + '" style="color:var(--out);text-decoration:none" aria-label="Elimina ' + esc(c) + '">✕</a>' : '') + '</span>'; }).join('') + '</div><form data-add="' + t[0] + '" class="row2" style="margin-top:6px"><input class="search" name="n" placeholder="Nuova categoria di ' + t[1].toLowerCase() + '"><button class="btn" style="margin:0;flex:none;width:90px">Aggiungi</button></form>';
    });
    openSheet(h, function (sh) {
      $$('[data-add]', sh).forEach(function (f) { f.onsubmit = function (e) { e.preventDefault(); try { MC.addCategory(S, f.dataset.add, f.n.value); save(); draw(); } catch (er) { toast(er.message, true); } }; });
      $$('[data-rm]', sh).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); var p = a.dataset.rm.split('|'); ask('Eliminare la categoria "' + p[1] + '"? I movimenti passeranno a "' + (p[0] === 'in' ? 'Altre entrate' : 'Altro') + '".', 'Elimina', true).then(function (ok) { if (ok) { MC.removeCategory(S, p[0], p[1]); save(); render(); } draw(); }); }; });
    });
  }
  draw();
}
function moneyForm(title, label, cur, cb, extra) {
  openSheet('<h2>' + esc(title) + '</h2><form id="mf"><label class="field"><span>' + esc(label) + '</span><input name="v" inputmode="decimal" value="' + (cur ? MC.centsToInput(cur) : '') + '" placeholder="0,00"></label><button class="btn" type="submit">Salva</button>' + (extra || '') + '</form>', function (sh) {
    $('#mf', sh).onsubmit = function (e) { e.preventDefault(); var v = this.v.value.trim() === '' ? 0 : MC.parseAmount(this.v.value); if (v == null || v < 0) return toast('Importo non valido', true); cb(v); save(); closeSheet(); render(); toast('Salvato'); };
    setTimeout(function () { $('input', sh).focus(); }, 60);
  });
}
function openGoals() {
  var b = MC.getBudget(S, S.activeGroup);
  openSheet('<h2>Obiettivi di risparmio</h2><form id="mf"><label class="field"><span>Obiettivo mensile (€)</span><input name="m" inputmode="decimal" value="' + (b.saveMonth ? MC.centsToInput(b.saveMonth) : '') + '" placeholder="0,00"></label><label class="field"><span>Obiettivo annuale (€)</span><input name="y" inputmode="decimal" value="' + (b.saveYear ? MC.centsToInput(b.saveYear) : '') + '" placeholder="0,00"></label><button class="btn" type="submit">Salva</button></form>', function (sh) {
    $('#mf', sh).onsubmit = function (e) { e.preventDefault(); var m = this.m.value.trim() ? MC.parseAmount(this.m.value) : 0, y = this.y.value.trim() ? MC.parseAmount(this.y.value) : 0; if (m == null || y == null || m < 0 || y < 0) return toast('Importo non valido', true); b.saveMonth = m; b.saveYear = y; save(); closeSheet(); render(); toast('Salvato'); };
  });
}
function catBudget(cat) {
  var b = MC.getBudget(S, S.activeGroup);
  function form(c) {
    moneyForm('Budget: ' + c, 'Limite mensile (€) · vuoto per rimuoverlo', b.categories[c] || 0, function (v) { if (v > 0) b.categories[c] = v; else delete b.categories[c]; });
  }
  if (cat) return form(cat);
  openSheet('<h2>Scegli la categoria</h2><label class="field"><select id="cs">' + S.categories.out.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label><button class="btn" id="go">Continua</button>', function (sh) { $('#go', sh).onclick = function () { var c = $('#cs', sh).value; form(c); }; });
}

/* ================= backup / esportazioni ================= */
function download(name, text, type) {
  var blob = new Blob([text], { type: type || 'application/octet-stream' }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function stamp() { var d = new Date(); return d.getFullYear() + MC.fmtDate(MC.todayISO()).slice(3, 5) + MC.fmtDate(MC.todayISO()).slice(0, 2); }
function readFile(file, asText) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; asText ? r.readAsText(file) : r.readAsArrayBuffer(file); }); }
function openBackup() {
  openSheet('<h2>Backup e ripristino</h2><p class="hint" style="margin-top:-6px">Il backup contiene tutti i gruppi, categorie, entrate, uscite e budget. Le statistiche si ricalcolano dai movimenti.</p><button class="btn" id="bk">Scarica backup (JSON)</button><button class="btn sec" id="rs">Ripristina da file…</button><input type="file" id="rf" accept=".json,application/json" class="hidden">', function (sh) {
    $('#bk', sh).onclick = function () { download('MoneyControlAI-backup-' + stamp() + '.json', JSON.stringify(MC.makeBackup(S), null, 1), 'application/json'); S.settings.lastBackup = Date.now(); save(); toast('Backup scaricato: lo trovi in Download'); };
    $('#rs', sh).onclick = function () { $('#rf', sh).click(); };
    $('#rf', sh).onchange = function () {
      var f = this.files[0]; if (!f) return;
      readFile(f, true).then(function (t) {
        var o = JSON.parse(t), v = MC.validateBackup(o);
        openSheet('<h2>Backup trovato</h2><p>' + v.groups.length + ' gruppi · ' + v.txs.length + ' movimenti' + (v.dropped ? ' · ' + v.dropped + ' righe non valide ignorate' : '') + '</p><button class="btn" id="mg">Unisci ai dati attuali</button><div class="hint">Aggiunge i gruppi e i movimenti mancanti, senza toccare né duplicare quelli già presenti.</div><button class="btn danger" id="rp">Sostituisci tutto</button><div class="hint">Cancella i dati attuali e li rimpiazza con quelli del backup.</div><button class="btn sec" id="cn">Annulla</button>', function (s2) {
          $('#mg', s2).onclick = function () { var r = MC.restoreMerge(S, o); save(); closeSheet(); render(); toast('Aggiunti ' + r.groups + ' gruppi e ' + r.txs + ' movimenti'); };
          $('#rp', s2).onclick = function () { ask('Sostituire TUTTI i dati attuali con il backup?', 'Sostituisci', true).then(function (ok) { if (!ok) return; var r = MC.restoreReplace(S, o); MC.ensureDefaultGroup(S); save(); render(); toast('Ripristinati ' + r.groups + ' gruppi e ' + r.txs + ' movimenti'); }); };
          $('#cn', s2).onclick = closeSheet;
        });
      }).catch(function (e) { toast(e.message && /backup/.test(e.message) ? e.message : 'File non valido', true); });
      this.value = '';
    };
  });
}

/* ================= importazione estratti conto ================= */
var libs = {};
function loadScript(url) { return libs[url] || (libs[url] = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = function () { delete libs[url]; rej(new Error('Impossibile caricare il componente: serve internet la prima volta.')); }; document.head.appendChild(s); })); }
function ymdLocal(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function readExcel(buf) {
  return loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js').then(function () {
    var wb = XLSX.read(buf, { type: 'array', cellDates: true }), best = null;
    wb.SheetNames.forEach(function (n) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '' });
      var res = MC.mapRows(rows.map(function (r) { return r.map(function (c) { return c instanceof Date ? ymdLocal(c) : c; }); }));
      if (!best || (res.rows && res.rows.length > best.rows.length)) best = res;
    });
    return best || { rows: [], skipped: 0, error: 'Il file Excel è vuoto.' };
  });
}
function readPdf(buf) {
  var base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  return loadScript(base + 'pdf.min.js').then(function () { return fetch(base + 'pdf.worker.min.js'); }).then(function (r) { return r.text(); }).then(function (code) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    return pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  }).then(function (pdf) {
    var lines = [], p = Promise.resolve();
    for (var i = 1; i <= pdf.numPages; i++) (function (n) { p = p.then(function () { return pdf.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
      var items = tc.items.filter(function (x) { return x.str.trim(); }).map(function (x) { return { s: x.str, x: x.transform[4], y: Math.round(x.transform[5]) }; });
      items.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var cur = null; items.forEach(function (it) { if (cur && Math.abs(cur.y - it.y) <= 3) cur.t.push(it); else { cur = { y: it.y, t: [it] }; lines.push(cur); } });
    }); })(i);
    return p.then(function () {
      var txt = lines.map(function (l) { return l.t ? l.t.sort(function (a, b) { return a.x - b.x; }).map(function (x) { return x.s; }).join(' ') : ''; });
      if (!txt.join('').trim()) return { rows: [], skipped: 0, error: 'Questo PDF non contiene testo selezionabile (è una scansione). Scarica dalla tua banca il CSV o l\'Excel.' };
      var res = MC.parseStatementLines(txt);
      if (!res.rows.length) res.error = 'Non ho riconosciuto operazioni in questo PDF. Prova con il CSV o l\'Excel della banca.';
      return res;
    });
  });
}
function openImport() {
  ui.imp = { groupId: S.activeGroup, rows: null, error: '', file: '', skipped: 0, showDup: true };
  drawImport();
}
function drawImport() {
  var im = ui.imp;
  var h = '<label class="field"><span>1. In quale gruppo inserire le operazioni?</span><select id="ig">' + S.groups.map(function (g) { return '<option value="' + g.id + '" ' + (g.id === im.groupId ? 'selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select></label>';
  h += '<div class="field"><span>2. Scegli il file dell\'estratto conto</span><button class="btn sec" id="pick" style="margin:0">Scegli file (CSV, Excel, PDF)…</button><input type="file" id="ifile" accept=".csv,.txt,.tsv,.xlsx,.xls,.pdf,text/csv" class="hidden"><div class="hint">' + (im.file ? 'File: ' + esc(im.file) : 'Excel e PDF usano un componente che si scarica la prima volta (serve internet). Il CSV funziona sempre, anche offline. I PDF devono avere testo selezionabile.') + '</div></div>';
  if (im.error) h += '<div class="alert danger">' + esc(im.error) + '</div>';
  if (im.busy) h += '<div class="alert info">Lettura del file in corso…</div>';
  if (im.rows) {
    h += '<div class="card" id="isum"></div><div class="btnrow" style="margin-bottom:10px"><button class="chip" id="sall">Seleziona tutto</button><button class="chip" id="snone">Nessuno</button><button class="chip ' + (im.showDup ? 'on' : '') + '" id="sdup">Mostra duplicati</button></div><div id="irows"></div>';
  }
  openScreen('Importa estratto conto', h + (im.rows ? '<div class="stickybar"><div class="in"><button class="btn" id="idone" style="margin:0">Importa</button></div></div>' : ''), mountImport, function () { ui.imp = null; });
}
function mountImport(sc) {
  var im = ui.imp;
  $('#ig', sc).onchange = function () { im.groupId = this.value; if (im.rows) { prepRows(im.raw); drawImport(); } };
  $('#pick', sc).onclick = function () { $('#ifile', sc).click(); };
  $('#ifile', sc).onchange = function () {
    var f = this.files[0]; if (!f) return; im.file = f.name; im.error = ''; im.rows = null; im.busy = true; drawImport();
    var ext = (f.name.split('.').pop() || '').toLowerCase(), p;
    if (ext === 'xlsx' || ext === 'xls') p = readFile(f, false).then(readExcel);
    else if (ext === 'pdf') p = readFile(f, false).then(readPdf);
    else p = readFile(f, true).then(function (t) { return MC.parseStatement(t); });
    p.then(function (res) {
      im.busy = false;
      if (res.error) { im.error = res.error; return drawImport(); }
      if (!res.rows.length) { im.error = 'Non ho trovato operazioni in questo file.'; return drawImport(); }
      im.skipped = res.skipped; im.raw = res.rows; prepRows(res.rows); drawImport();
    }).catch(function (e) { im.busy = false; im.error = e.message || 'Impossibile leggere il file.'; drawImport(); });
  };
  if (!im.rows) return;
  var rowsEl = $('#irows', sc);
  function sum() {
    var s = MC.importSummary(im.rows), g = MC.getGroup(S, im.groupId);
    $('#isum', sc).innerHTML = '<h3 style="margin-bottom:6px">Riepilogo prima di salvare</h3><div class="row2"><div><div class="k">Da importare</div><b>' + s.selected + ' di ' + s.total + '</b></div><div><div class="k">Entrate</div><b class="in">' + fmt(s.income) + '</b></div><div><div class="k">Uscite</div><b class="out">' + fmt(s.expense) + '</b></div></div><div class="hint" style="margin-bottom:0">Gruppo: <b>' + esc(g.name) + '</b> · duplicati certi: ' + s.duplicates + ' · possibili: ' + s.maybeDuplicates + ' · da controllare: ' + s.doubts + (im.skipped ? ' · righe ignorate: ' + im.skipped : '') + '</div>';
    var b = $('#idone', sc); b.textContent = 'Importa ' + s.selected + ' operazioni in "' + g.name + '"'; b.disabled = !s.selected;
  }
  function rowsHtml() {
    return im.rows.map(function (r) {
      if (!im.showDup && r.dup) return '';
      var cl = r.type === 'out' ? S.categories.out : S.categories.in;
      return '<div class="improw ' + (r.selected ? '' : 'off') + '" data-i="' + r.idx + '"><div class="l1"><input type="checkbox" data-sel ' + (r.selected ? 'checked' : '') + ' aria-label="Importa"><span class="sub">' + MC.fmtDate(r.date) + '</span><b class="' + r.type + '" style="margin-left:auto">' + (r.type === 'out' ? '-' : '+') + fmt(r.amount) + '</b></div>' +
        (r.dup ? '<span class="badge ' + (r.dup === 'sure' ? 'd' : 'w') + '">' + (r.dup === 'sure' ? 'Già presente' : 'Possibile duplicato') + '</span> ' : '') + (r.doubt ? '<span class="badge w">' + esc(r.doubt) + '</span>' : '') +
        '<input class="d" data-desc value="' + esc(r.description) + '" placeholder="Descrizione" style="margin-top:6px"><div class="l3"><select data-cat>' + (cl.indexOf(r.category) < 0 ? '<option>' + esc(r.category) + '</option>' : '') + cl.map(function (c) { return '<option ' + (c === r.category ? 'selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select><button data-flip>' + (r.type === 'out' ? '↔ Uscita' : '↔ Entrata') + '</button></div></div>';
    }).join('');
  }
  rowsEl.innerHTML = rowsHtml(); sum();
  rowsEl.onchange = function (e) {
    var el = e.target.closest('.improw'); if (!el) return; var r = im.rows[+el.dataset.i];
    if (e.target.matches('[data-sel]')) { r.selected = e.target.checked; el.classList.toggle('off', !r.selected); }
    if (e.target.matches('[data-cat]')) r.category = e.target.value;
    if (e.target.matches('[data-desc]')) r.description = e.target.value;
    sum();
  };
  rowsEl.onclick = function (e) {
    var b = e.target.closest('[data-flip]'); if (!b) return; var r = im.rows[+b.closest('.improw').dataset.i];
    r.type = r.type === 'out' ? 'in' : 'out'; r.category = MC.suggestCategory(r.bank || r.description, r.type, MC.buildLearnMap(MC.forGroup(S, im.groupId)));
    rowsEl.innerHTML = rowsHtml(); sum();
  };
  $('#sall', sc).onclick = function () { im.rows.forEach(function (r) { r.selected = true; }); rowsEl.innerHTML = rowsHtml(); sum(); };
  $('#snone', sc).onclick = function () { im.rows.forEach(function (r) { r.selected = false; }); rowsEl.innerHTML = rowsHtml(); sum(); };
  $('#sdup', sc).onclick = function () { im.showDup = !im.showDup; this.classList.toggle('on', im.showDup); rowsEl.innerHTML = rowsHtml(); };
  $('#idone', sc).onclick = function () {
    var s = MC.importSummary(im.rows);
    var risky = im.rows.filter(function (r) { return r.selected && (r.dup || r.doubt); }).length;
    function go() { var n = MC.commitImport(S, im.groupId, im.rows); S.activeGroup = im.groupId; save(); ui.imp = null; closeScreen(); ui.tab = 'txs'; ui.search = { text: '', type: '', all: true }; render(); toast('Importate ' + n + ' operazioni'); }
    if (risky) ask(risky + ' operazioni selezionate sono dubbie o possibili duplicati. Importarle comunque?', 'Importa', false).then(function (ok) { if (ok) go(); }); else go();
  };
}
function prepRows(raw) {
  var rows = raw.map(function (r) { return { date: r.date, type: r.type, amount: r.amount, description: r.description, doubt: r.doubt }; });
  ui.imp.rows = MC.prepareImport(rows, MC.forGroup(S, ui.imp.groupId));
}

/* ================= sicurezza: PIN e impronta ================= */
var lockTime = 0, pinTry = 0;
function sha(s) {
  if (window.crypto && crypto.subtle) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Promise.resolve('x' + h);
}
function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
function maybeLock() { if (S && S.settings.pinHash && Date.now() - lockTime > 30000 && lockTime) showLock(); }
function showLock() {
  var L = $('#lock'), pin = '', msg = '';
  function draw() {
    L.classList.remove('hidden');
    L.innerHTML = '<div style="font-size:42px">🔒</div><h1>MoneyControl AI</h1><div class="sub" style="color:#fff;opacity:.8">Inserisci il PIN</div><div class="pins">' + [0, 1, 2, 3, 4, 5].slice(0, Math.max(4, pin.length)).map(function (i) { return '<i class="' + (i < pin.length ? 'f' : '') + '"></i>'; }).join('') + '</div><div class="msg" role="alert">' + esc(msg) + '</div><div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(function (k) { return '<button data-k="' + k + '" aria-label="' + k + '">' + k + '</button>'; }).join('') + '</div>' + (S.settings.bioId ? '<button class="ghost" id="bio">Usa impronta digitale</button>' : '');
    $$('[data-k]', L).forEach(function (b) { b.onclick = function () { key(b.dataset.k); }; });
    var bb = $('#bio', L); if (bb) bb.onclick = bio;
  }
  function key(k) {
    if (k === '⌫') pin = pin.slice(0, -1); else if (k === '✓') return check(); else if (pin.length < 6) pin += k;
    msg = ''; draw(); if (pin.length === 6) check();
  }
  function check() {
    if (pin.length < 4) return;
    sha(S.settings.pinSalt + pin).then(function (h) {
      if (h === S.settings.pinHash) { pinTry = 0; L.classList.add('hidden'); L.innerHTML = ''; lockTime = 0; render(); }
      else { pinTry++; pin = ''; msg = pinTry >= 5 ? 'Troppi tentativi: attendi 10 secondi' : 'PIN errato'; draw(); if (pinTry >= 5) { L.style.pointerEvents = 'none'; setTimeout(function () { L.style.pointerEvents = ''; pinTry = 0; msg = ''; draw(); }, 10000); } }
    });
  }
  function bio() {
    navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(S.settings.bioId) }], userVerification: 'required', timeout: 60000 } })
      .then(function () { L.classList.add('hidden'); L.innerHTML = ''; lockTime = 0; render(); }).catch(function () { msg = 'Impronta non riconosciuta: usa il PIN'; draw(); });
  }
  draw(); document.addEventListener('keydown', function kd(e) { if (L.classList.contains('hidden')) return document.removeEventListener('keydown', kd); if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); else if (e.key === 'Enter') key('✓'); });
  if (S.settings.bioId && !lockTime) setTimeout(bio, 350);
}
function openSecurity() {
  var s = S.settings;
  openSheet('<h2>Sicurezza</h2>' + (s.pinHash ? '<div class="alert info">PIN attivo' + (s.bioId ? ' · impronta attiva' : '') + '. L\'app si blocca dopo 30 secondi in background.</div><button class="btn sec" id="np">Cambia PIN</button>' + (s.bioId ? '<button class="btn sec" id="rb">Disattiva impronta</button>' : '<button class="btn sec" id="eb">Attiva impronta digitale</button>') + '<button class="btn danger" id="dp">Rimuovi PIN</button>' : '<p class="hint">Il PIN blocca l\'accesso all\'app su questo telefono. Se lo dimentichi, l\'unico modo è cancellare i dati dell\'app, quindi fai prima un backup.</p><button class="btn" id="np">Imposta PIN</button>') + '<div class="hint">Nota: il PIN protegge l\'apertura dell\'app, non cifra i dati. Per proteggere anche il telefono usa il blocco schermo di Android.</div>', function (sh) {
    var np = $('#np', sh); if (np) np.onclick = setPin;
    var dp = $('#dp', sh); if (dp) dp.onclick = function () { ask('Rimuovere il PIN?', 'Rimuovi', true).then(function (ok) { if (ok) { delete s.pinHash; delete s.pinSalt; delete s.bioId; save(); render(); toast('PIN rimosso'); } }); };
    var rb = $('#rb', sh); if (rb) rb.onclick = function () { delete s.bioId; save(); closeSheet(); render(); };
    var eb = $('#eb', sh); if (eb) eb.onclick = function () {
      if (!window.PublicKeyCredential || !navigator.credentials) return toast('Questo browser non supporta l\'impronta per le web app', true);
      navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'MoneyControl AI' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'utente', displayName: 'Utente' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } })
        .then(function (c) { s.bioId = b64(c.rawId); save(); closeSheet(); render(); toast('Impronta attivata'); }).catch(function () { toast('Impronta non attivata (annullata o non disponibile)', true); });
    };
  });
}
function setPin() {
  var first = '';
  function ask1(step) {
    openSheet('<h2>' + (step === 1 ? 'Scegli un PIN (4-6 cifre)' : 'Ripeti il PIN') + '</h2><form id="pf"><label class="field"><input name="p" type="password" inputmode="numeric" maxlength="6" autocomplete="off" style="font-size:24px;letter-spacing:8px;text-align:center"></label><button class="btn" type="submit">Continua</button></form>', function (sh) {
      $('#pf', sh).onsubmit = function (e) {
        e.preventDefault(); var v = this.p.value;
        if (!/^\d{4,6}$/.test(v)) return toast('Il PIN deve avere da 4 a 6 cifre', true);
        if (step === 1) { first = v; return ask1(2); }
        if (v !== first) { toast('I PIN non coincidono', true); return ask1(1); }
        var salt = Math.random().toString(36).slice(2) + Date.now();
        sha(salt + v).then(function (h) { S.settings.pinSalt = salt; S.settings.pinHash = h; save(); closeSheet(); render(); toast('PIN impostato'); });
      };
      setTimeout(function () { $('input', sh).focus(); }, 60);
    });
  }
  ask1(1);
}

/* ================= eventi ================= */
var deferredInstall = null, persisted = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; if (S && ui.tab === 'more') render(); });
window.addEventListener('appinstalled', function () { deferredInstall = null; toast('App installata'); });

document.addEventListener('click', function (e) {
  var tab = e.target.closest('[data-tab]'); if (tab) { ui.tab = tab.dataset.tab; render(); window.scrollTo(0, 0); return; }
  if (e.target.closest('#fab')) return openTx();
  var a = e.target.closest('[data-act]'); if (!a) return;
  var act = a.dataset.act;
  var A = {
    groups: function () { openGroups(); },
    prevm: function () { ui.month = MC.addMonths(ui.month, -1); render(); }, nextm: function () { ui.month = MC.addMonths(ui.month, 1); render(); },
    prevyr: function () { ui.month = MC.addMonths(ui.month, -12); render(); }, nextyr: function () { ui.month = MC.addMonths(ui.month, 12); render(); },
    prevy: function () { ui.ana.year--; render(); }, nexty: function () { ui.ana.year++; render(); },
    edit: function () { openTx(a.dataset.id); },
    ftype: function () { ui.search.type = a.dataset.v; render(); }, fall: function () { ui.search.all = !ui.search.all; render(); }, fcat: function () { ui.search.cat = ''; render(); },
    amode: function () { ui.ana.mode = a.dataset.v; render(); },
    catdet: function () { ui.search = { text: '', type: 'out', all: false, cat: a.dataset.c }; if (ui.ana.mode !== 'month') ui.search.all = true; ui.tab = 'txs'; render(); },
    setbud: function () { var b = MC.getBudget(S, S.activeGroup); moneyForm('Budget mensile', 'Spesa massima al mese (€) · vuoto per rimuoverlo', b.monthly, function (v) { b.monthly = v; }); },
    setcatbud: function () { catBudget(a.dataset.c); }, addcatbud: function () { catBudget(); }, setgoals: openGoals,
    import: openImport, cats: openCats, backup: openBackup, security: openSecurity,
    months: function () {
      var g = G(), cur = g.startDay || 1, opts = ''; for (var i = 1; i <= 28; i++) opts += '<option value="' + i + '" ' + (i === cur ? 'selected' : '') + '>' + (i === 1 ? '1 (mese di calendario)' : i) + '</option>';
      openSheet('<h2>Mesi e saldo</h2><p class="hint" style="margin-top:-6px">Per il gruppo <b>' + esc(g.name) + '</b>.</p><form id="sf"><div class="seg"><button type="button" data-c="0">Ogni mese riparte da 0</button><button type="button" data-c="1">Il saldo continua</button></div><div class="hint" id="ch"></div><label class="field"><span>Il mese parte il giorno</span><select name="d">' + opts + '</select></label><div class="hint">Esempio: se lo stipendio arriva il 27, scegli 27 e il mese va dal 27 al 26 del mese dopo.</div><button class="btn" type="submit">Salva</button></form>', function (sh) {
        var carry = g.carry === true;
        function txt() { $('#ch', sh).innerHTML = carry ? 'Il saldo porta avanti i soldi dei mesi precedenti.' : 'A inizio mese saldo, entrate, uscite e risparmio ripartono da 0 (più il saldo di partenza, di solito 0). I mesi passati restano salvati: li rivedi con le frecce ‹ ›.'; $$('[data-c]', sh).forEach(function (b) { b.classList.toggle('on', (b.dataset.c === '1') === carry); }); }
        $$('[data-c]', sh).forEach(function (b) { b.onclick = function () { carry = b.dataset.c === '1'; txt(); }; });
        txt();
        $('#sf', sh).onsubmit = function (e) { e.preventDefault(); g.startDay = +this.d.value; g.carry = carry; save(); closeSheet(); render(); toast('Salvato'); };
      });
    },
    initbal: function () { var g = G(); moneyForm('Saldo iniziale · ' + g.name, 'Quanto avevi nel gruppo prima del primo movimento (€)', g.initial, function (v) { MC.setInitial(S, g.id, v); }, '<div class="hint">Può essere anche negativo, ad esempio -200,00.</div>'); },
    exportcsv: function () { download('MoneyControlAI-' + G().name.replace(/[^\w\-]+/g, '_') + '-' + stamp() + '.csv', MC.exportCSV(S, S.activeGroup), 'text/csv;charset=utf-8'); toast('CSV scaricato'); },
    theme: function () { openSheet('<h2>Aspetto</h2>' + [['auto', 'Automatico (come il telefono)'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(function (t) { return '<button class="btn ' + ((S.settings.theme || 'auto') === t[0] ? '' : 'sec') + '" data-th="' + t[0] + '">' + t[1] + '</button>'; }).join(''), function (sh) { $$('[data-th]', sh).forEach(function (b) { b.onclick = function () { S.settings.theme = b.dataset.th; applyTheme(); save(); closeSheet(); render(); }; }); }); },
    install: function () { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } }
  };
  if (A[act]) A[act]();
});
document.addEventListener('input', function (e) {
  if (e.target.id === 'q') { ui.search.text = e.target.value; var pos = e.target.selectionStart; render(); var q = $('#q'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} } }
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'rfrom') { ui.ana.from = e.target.value; render(); }
  if (e.target.id === 'rto') { ui.ana.to = e.target.value; render(); }
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); } });

/* ================= avvio ================= */
function boot() {
  loadState().then(function (st) {
    S = MC.newState();
    if (st && st.groups) { Object.assign(S, st); S.settings = Object.assign({ theme: 'auto' }, st.settings || {}); S.categories = st.categories || S.categories; S.budgets = st.budgets || {}; }
    MC.ensureDefaultGroup(S); S.groups.forEach(function (g) { MC.getBudget(S, g.id); });
    applyTheme(); render();
    if (S.settings.pinHash) showLock();
    if (!st) save();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (p) { persisted = p; if (ui.tab === 'more') render(); }).catch(function () {});
    window.__mc = { get state() { return S; }, flush: flush, ui: ui };
    window.__ready = true;
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      reg.addEventListener('updatefound', function () { var nw = reg.installing; if (nw) nw.addEventListener('statechange', function () { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Aggiornamento pronto: riapri l\'app'); }); });
    }).catch(function () {});
  }
}
boot();
})();
