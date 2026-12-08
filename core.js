/* MoneyControl AI - motore di calcolo (puro, senza interfaccia).
   Tutti gli importi sono interi in CENTESIMI: nessun errore di arrotondamento. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MC = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var IN_CATS = ['Stipendio', 'Bonus', 'Straordinari', 'Bonifici ricevuti', 'Vendite', 'Regali', 'Rimborsi', 'Altre entrate'];
  var OUT_CATS = ['Automobile', 'Moto', 'Carburante', 'Assicurazione', 'Manutenzione', 'Alimentari', 'Supermercato', 'Ristoranti', 'Bar', 'Shopping', 'Abbigliamento', 'Casa', 'Affitto e mutuo', 'Bollette', 'Telefono', 'Abbonamenti', 'Salute', 'Farmacia', 'Viaggi', 'Vacanze', 'Svago', 'Regali', 'Altro'];
  var METHODS = ['Carta', 'Contanti', 'Bonifico', 'Addebito diretto', 'App / Satispay', 'Altro'];
  var MONTHS_IT = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  var MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

  function pad(n) { return String(n).padStart(2, '0'); }
  var START_DAY = 1;
  function setStartDay(n) { n = n | 0; START_DAY = (n >= 1 && n <= 28) ? n : 1; }
  function getStartDay() { return START_DAY; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }

  /* ---------- importi ---------- */
  function parseAmount(s) {
    if (typeof s === 'number') return isFinite(s) ? Math.round(s * 100) : null;
    if (s == null) return null;
    var t = String(s).trim().replace(/[€\s ]/g, '').replace(/EUR/i, '');
    if (!t) return null;
    var neg = false;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    if (t[0] === '-' || t[0] === '−') { neg = true; t = t.slice(1); }
    else if (t[0] === '+') t = t.slice(1);
    if (t[t.length - 1] === '-') { neg = true; t = t.slice(0, -1); }
    if (!/^[\d.,]+$/.test(t)) return null;
    var lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
    if (lc > -1 && ld > -1) {
      if (lc > ld) t = t.replace(/\./g, '').replace(',', '.');
      else t = t.replace(/,/g, '');
    } else if (lc > -1) {
      if ((t.match(/,/g) || []).length > 1) t = t.replace(/,/g, '');
      else t = t.replace(',', '.');
    } else if (ld > -1) {
      var parts = t.split('.');
      if (parts.length > 2) t = t.replace(/\./g, '');
      else if (parts[1].length === 3 && parts[0] !== '0' && parts[0] !== '') t = t.replace('.', '');
    }
    var p = t.split('.'), ip = p[0] || '0', fp = p[1] || '';
    if (!/^\d+$/.test(ip) || (fp && !/^\d+$/.test(fp))) return null;
    var cents;
    if (fp.length <= 2) cents = parseInt(ip, 10) * 100 + parseInt((fp + '00').slice(0, 2), 10);
    else cents = Math.round(parseFloat(ip + '.' + fp) * 100);
    if (!isFinite(cents)) return null;
    return neg ? -cents : cents;
  }
  function fmt(c) {
    var neg = c < 0; c = Math.abs(Math.round(c));
    var i = Math.floor(c / 100), f = c % 100;
    return (neg ? '-' : '') + String(i).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + pad(f) + ' €';
  }
  function fmtPct(p) { return p == null ? 'n/d' : String(p).replace('.', ',') + '%'; }
  function centsToInput(c) { return (c / 100).toFixed(2).replace('.', ','); }

  /* ---------- date (stringhe ISO AAAA-MM-GG, nessun problema di fuso orario) ---------- */
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function validYMD(y, m, d) { return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m); }
  function isISO(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return validYMD(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10));
  }
  function iso(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function todayISO() { var n = new Date(); return iso(n.getFullYear(), n.getMonth() + 1, n.getDate()); }
  function monthKey(d) { var k = d.slice(0, 7); return (START_DAY > 1 && +d.slice(8, 10) < START_DAY) ? addMonths(k, -1) : k; }
  function addMonths(key, n) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7);
    var t = y * 12 + (m - 1) + n;
    return Math.floor(t / 12) + '-' + pad((t % 12) + 1);
  }
  function monthRange(key) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7);
    if (START_DAY > 1) return [key + '-' + pad(START_DAY), addMonths(key, 1) + '-' + pad(START_DAY - 1)];
    return [key + '-01', key + '-' + pad(daysInMonth(y, m))];
  }
  function daysBetween(a, b) {
    var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000) + 1;
  }
  function periodLabel(key) {
    if (START_DAY === 1) return monthLabel(key);
    var r = monthRange(key);
    return +r[0].slice(8, 10) + ' ' + MONTHS_SHORT[+r[0].slice(5, 7) - 1].toLowerCase() + ' \u2013 ' + +r[1].slice(8, 10) + ' ' + MONTHS_SHORT[+r[1].slice(5, 7) - 1].toLowerCase() + ' ' + r[1].slice(0, 4);
  }
  function monthLabel(key) { return MONTHS_IT[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4); }
  function monthShort(key) { return MONTHS_SHORT[+key.slice(5, 7) - 1]; }
  function fmtDate(d) { return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }

  function parseDateLoose(v) {
    if (v == null) return null;
    var s = String(v).trim(); if (!s) return null;
    var m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T\s,].*)?$/))) return validYMD(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : null;
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?:[T\s,].*)?$/))) {
      var y = +m[3]; if (m[3].length === 2) y += 2000;
      return validYMD(y, +m[2], +m[1]) ? iso(y, +m[2], +m[1]) : null;
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-zàù]{3,9})\.?\s+(\d{4})$/))) {
      var idx = MONTHS_SHORT.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase().slice(0, 3));
      if (idx > -1 && validYMD(+m[3], idx + 1, +m[1])) return iso(+m[3], idx + 1, +m[1]);
    }
    return null;
  }

  /* ---------- stato e gruppi ---------- */
  function newState() {
    return { version: 1, groups: [], categories: { in: IN_CATS.slice(), out: OUT_CATS.slice() }, txs: [], budgets: {}, settings: { theme: 'auto' }, activeGroup: null };
  }
  function ensureDefaultGroup(state) {
    if (!state.groups.length) { var g = addGroup(state, 'Personale', 0); state.activeGroup = g.id; }
    if (!state.groups.some(function (g) { return g.id === state.activeGroup; })) state.activeGroup = state.groups[0].id;
    return state;
  }
  function addGroup(state, name, initial) {
    name = String(name || '').trim();
    if (!name) throw new Error('Inserisci un nome per il gruppo');
    if (state.groups.some(function (g) { return g.name.toLowerCase() === name.toLowerCase(); })) throw new Error('Esiste già un gruppo con questo nome');
    var g = { id: uid(), name: name, initial: initial | 0, startDay: 1, createdAt: Date.now() };
    state.groups.push(g); state.budgets[g.id] = emptyBudget();
    return g;
  }
  // Azzeramento manuale: i movimenti attuali passano in un gruppo "archivio" (nulla viene cancellato),
  // il gruppo originale riparte vuoto con il saldo di partenza indicato (di solito 0). Budget e obiettivi restano.
  function resetGroup(state, id, opening, today) {
    var g = getGroup(state, id), txs = forGroup(state, id);
    var base = g.name + ' (archivio ' + fmtDate(today) + ')', name = base, n = 2;
    while (state.groups.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) name = base + ' ' + n++;
    var arch = null;
    if (txs.length || g.initial) {
      arch = { id: uid(), name: name, initial: g.initial, startDay: g.startDay || 1, archived: true, createdAt: Date.now() };
      state.groups.push(arch);
      state.budgets[arch.id] = JSON.parse(JSON.stringify(getBudget(state, id)));
      txs.forEach(function (t) { t.groupId = arch.id; });
    }
    g.initial = opening | 0;
    return { archive: arch, moved: txs.length };
  }
  function renameGroup(state, id, name) {
    name = String(name || '').trim(); if (!name) throw new Error('Inserisci un nome per il gruppo');
    if (state.groups.some(function (g) { return g.id !== id && g.name.toLowerCase() === name.toLowerCase(); })) throw new Error('Esiste già un gruppo con questo nome');
    getGroup(state, id).name = name;
  }
  function setInitial(state, id, cents) { getGroup(state, id).initial = cents | 0; }
  function deleteGroup(state, id) {
    if (state.groups.length <= 1) throw new Error('Deve esistere almeno un gruppo');
    getGroup(state, id);
    state.groups = state.groups.filter(function (g) { return g.id !== id; });
    state.txs = state.txs.filter(function (t) { return t.groupId !== id; });
    delete state.budgets[id];
    if (state.activeGroup === id) state.activeGroup = state.groups[0].id;
  }
  function getGroup(state, id) {
    for (var i = 0; i < state.groups.length; i++) if (state.groups[i].id === id) return state.groups[i];
    throw new Error('Gruppo non trovato');
  }
  function forGroup(state, id) { return state.txs.filter(function (t) { return t.groupId === id; }); }
  function emptyBudget() { return { monthly: 0, categories: {}, saveMonth: 0, saveYear: 0 }; }
  function getBudget(state, id) { if (!state.budgets[id]) state.budgets[id] = emptyBudget(); return state.budgets[id]; }

  /* ---------- movimenti ---------- */
  function validateTx(state, d) {
    if (!d.groupId || !state.groups.some(function (g) { return g.id === d.groupId; })) throw new Error('Gruppo non valido');
    if (d.type !== 'in' && d.type !== 'out') throw new Error('Tipo non valido');
    if (!Number.isInteger(d.amount) || d.amount <= 0) throw new Error('Importo non valido');
    if (!isISO(d.date)) throw new Error('Data non valida');
    if (!d.category) throw new Error('Scegli una categoria');
  }
  function addTx(state, d) {
    var t = {
      id: uid(), groupId: d.groupId, type: d.type, amount: d.amount, date: d.date,
      category: d.category, description: (d.description || '').trim(), note: (d.note || '').trim(),
      method: d.type === 'out' ? (d.method || '') : '', refund: d.type === 'in' && !!d.refund, ts: Date.now()
    };
    if (d.bank) t.bank = d.bank;
    validateTx(state, t);
    state.txs.push(t); return t;
  }
  function updateTx(state, id, patch) {
    var t = findTx(state, id);
    var n = Object.assign({}, t, patch, { id: t.id, groupId: t.groupId });
    if (n.type !== 'out') n.method = ''; else n.refund = false;
    n.refund = n.type === 'in' && !!n.refund;
    validateTx(state, n);
    Object.assign(t, n); return t;
  }
  function deleteTx(state, id) {
    var l = state.txs.length;
    state.txs = state.txs.filter(function (t) { return t.id !== id; });
    if (state.txs.length === l) throw new Error('Movimento non trovato');
  }
  function findTx(state, id) {
    for (var i = 0; i < state.txs.length; i++) if (state.txs[i].id === id) return state.txs[i];
    throw new Error('Movimento non trovato');
  }
  function searchTxs(txs, q) {
    q = q || {};
    var text = (q.text || '').toLowerCase().trim();
    return txs.filter(function (t) {
      if (q.type && t.type !== q.type) return false;
      if (q.category && t.category !== q.category) return false;
      if (q.from && t.date < q.from) return false;
      if (q.to && t.date > q.to) return false;
      if (text) {
        var hay = (t.description + ' ' + t.note + ' ' + t.category + ' ' + t.method + ' ' + centsToInput(t.amount)).toLowerCase();
        if (hay.indexOf(text) === -1) return false;
      }
      return true;
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0); });
  }

  /* ---------- categorie ---------- */
  function addCategory(state, type, name) {
    name = String(name || '').trim(); if (!name) throw new Error('Inserisci un nome');
    var list = state.categories[type];
    if (list.some(function (c) { return c.toLowerCase() === name.toLowerCase(); })) throw new Error('Categoria già esistente');
    list.push(name); return name;
  }
  function removeCategory(state, type, name) {
    var fallback = type === 'in' ? 'Altre entrate' : 'Altro';
    if (name === fallback) throw new Error('Questa categoria non si può eliminare');
    state.categories[type] = state.categories[type].filter(function (c) { return c !== name; });
    state.txs.forEach(function (t) { if (t.type === type && t.category === name) t.category = fallback; if (t.type === 'in' && type === 'out' && t.refund && t.category === name) t.category = fallback; });
    Object.keys(state.budgets).forEach(function (g) { if (state.budgets[g].categories) delete state.budgets[g].categories[name]; });
  }

  /* ---------- calcoli ---------- */
  // Un rimborso (entrata con refund=true) riduce la spesa della sua categoria: non conta come entrata.
  function summarize(txs, from, to) {
    var income = 0, expense = 0, count = 0;
    for (var i = 0; i < txs.length; i++) {
      var t = txs[i];
      if (from && t.date < from) continue;
      if (to && t.date > to) continue;
      count++;
      if (t.type === 'out') expense += t.amount;
      else if (t.refund) expense -= t.amount;
      else income += t.amount;
    }
    var saving = income - expense;
    var savingPct = income > 0 ? Math.round(saving * 10000 / income) / 100 : null;
    return { income: income, expense: expense, saving: saving, savingPct: savingPct, count: count };
  }
  function balanceAt(initial, txs, to) { return initial + summarize(txs, null, to).saving; }
  // Predefinito: il saldo riparte a ogni mese (saldo di partenza + entrate - uscite del solo mese).
  // Solo con group.carry === true il saldo continua da un mese all'altro.
  function balanceFor(group, txs, key) {
    var r = monthRange(key);
    if (group.carry !== true) return group.initial + summarize(txs, r[0], r[1]).saving;
    return balanceAt(group.initial, txs, r[1]);
  }
  function currentBalance(group, txs, today) {
    if (group.carry !== true) return balanceFor(group, txs, monthKey(today));
    return balanceAt(group.initial, txs, '9999-12-31');
  }
  function avgDaily(expense, days) { return days > 0 ? Math.round(expense / days) : 0; }
  function pctChange(cur, prev) { return prev ? Math.round((cur - prev) / Math.abs(prev) * 1000) / 10 : null; }
  function compare(cur, prev) {
    return {
      income: { abs: cur.income - prev.income, pct: pctChange(cur.income, prev.income) },
      expense: { abs: cur.expense - prev.expense, pct: pctChange(cur.expense, prev.expense) },
      saving: { abs: cur.saving - prev.saving, pct: pctChange(cur.saving, prev.saving) }
    };
  }
  function monthSummary(txs, key) { var r = monthRange(key); return summarize(txs, r[0], r[1]); }
  function monthlySeries(txs, endKey, n) {
    var out = [];
    for (var i = n - 1; i >= 0; i--) { var k = addMonths(endKey, -i), s = monthSummary(txs, k); out.push({ key: k, income: s.income, expense: s.expense, saving: s.saving }); }
    return out;
  }
  // Riepilogo cumulativo: dal primo giorno dell'anno (primo periodo di gennaio) fino alla fine del mese scelto.
  function ytd(txs, key) {
    var y = key.slice(0, 4), from = monthRange(y + '-01')[0], to = monthRange(key)[1], s = summarize(txs, from, to);
    s.from = from; s.to = to; s.year = +y; s.monthNo = +key.slice(5, 7);
    return s;
  }
  // Mese per mese con i totali progressivi (gennaio -> upTo)
  function cumulativeSeries(txs, year, upTo) {
    var rows = [], ci = 0, ce = 0;
    for (var m = 1; m <= (upTo || 12); m++) {
      var key = year + '-' + pad(m), s = monthSummary(txs, key);
      ci += s.income; ce += s.expense;
      rows.push({ key: key, income: s.income, expense: s.expense, diff: s.saving, cumIncome: ci, cumExpense: ce, cumDiff: ci - ce });
    }
    return rows;
  }
  function byCategory(txs, from, to, type) {
    var map = {}, order = [];
    function add(c, v) { if (!(c in map)) { map[c] = { total: 0, count: 0 }; order.push(c); } map[c].total += v; map[c].count++; }
    for (var i = 0; i < txs.length; i++) {
      var t = txs[i];
      if (from && t.date < from) continue; if (to && t.date > to) continue;
      if (type === 'out') { if (t.type === 'out') add(t.category, t.amount); else if (t.refund) add(t.category, -t.amount); }
      else if (t.type === 'in' && !t.refund) add(t.category, t.amount);
    }
    var all = order.map(function (c) { return { category: c, total: map[c].total, count: map[c].count }; });
    var total = all.reduce(function (a, x) { return a + x.total; }, 0);
    var items = all.filter(function (x) { return x.total > 0; }).sort(function (a, b) { return b.total - a.total; });
    var base = items.reduce(function (a, x) { return a + x.total; }, 0);
    items.forEach(function (x) { x.pct = base ? Math.round(x.total * 1000 / base) / 10 : 0; });
    return { items: items, total: total };
  }
  function forecast(txs, initial, today, key, carry) {
    var r = monthRange(key);
    if (today < r[0] || today > r[1]) return null;
    var dim = daysBetween(r[0], r[1]);
    var elapsed = daysBetween(r[0], today);
    var s = summarize(txs, r[0], today);
    var avg = s.expense / elapsed;
    var projectedExpense = Math.round(s.expense + avg * (dim - elapsed));
    var balanceNow = carry === false ? initial + s.saving : balanceAt(initial, txs, today);
    return {
      elapsed: elapsed, dim: dim, expenseSoFar: s.expense, incomeSoFar: s.income, projectedExpense: projectedExpense,
      projectedSaving: s.income - projectedExpense, balanceNow: balanceNow,
      projectedBalance: balanceNow - (projectedExpense - s.expense), reliable: elapsed >= 5
    };
  }
  function yearStats(txs, initial, year, carry) {
    var months = [], tot = { income: 0, expense: 0 };
    for (var m = 1; m <= 12; m++) {
      var key = year + '-' + pad(m), s = monthSummary(txs, key);
      months.push({ key: key, income: s.income, expense: s.expense, saving: s.saving, count: s.count, balance: carry === false ? initial + s.saving : balanceAt(initial, txs, monthRange(key)[1]) });
      tot.income += s.income; tot.expense += s.expense;
    }
    var withData = months.filter(function (x) { return x.count > 0; });
    var best = null, worst = null;
    withData.forEach(function (x) { if (!best || x.saving > best.saving) best = x; if (x.expense > 0 && (!worst || x.expense > worst.expense)) worst = x; });
    var cats = byCategory(txs, monthRange(year + '-01')[0], monthRange(year + '-12')[1], 'out').items;
    return { months: months, income: tot.income, expense: tot.expense, saving: tot.income - tot.expense, bestMonth: best, worstMonth: worst, topCategory: cats[0] || null };
  }

  /* ---------- budget e avvisi ---------- */
  function alerts(txs, budget, key, today) {
    var out = [], b = budget || emptyBudget(), r = monthRange(key);
    var s = summarize(txs, r[0], r[1]);
    var isCurrent = today >= r[0] && today <= r[1], isPast = today > r[1];
    if (b.monthly > 0) {
      var ratio = s.expense / b.monthly;
      if (ratio > 1) out.push({ level: 'danger', text: 'Budget mensile superato di ' + fmt(s.expense - b.monthly) + '.' });
      else if (ratio >= 0.8) out.push({ level: 'warn', text: 'Hai usato il ' + Math.round(ratio * 100) + '% del budget mensile (' + fmt(s.expense) + ' su ' + fmt(b.monthly) + ').' });
    }
    var cats = byCategory(txs, r[0], r[1], 'out').items;
    Object.keys(b.categories || {}).forEach(function (c) {
      var lim = b.categories[c]; if (!(lim > 0)) return;
      var it = cats.filter(function (x) { return x.category === c; })[0]; var spent = it ? it.total : 0;
      if (spent > lim) out.push({ level: 'danger', text: c + ': budget superato di ' + fmt(spent - lim) + '.' });
      else if (spent >= lim * 0.8) out.push({ level: 'warn', text: c + ': usato il ' + Math.round(spent * 100 / lim) + '% del budget.' });
    });
    if (isCurrent || isPast) {
      var prev = [1, 2, 3].map(function (i) { return monthSummary(txs, addMonths(key, -i)); }).filter(function (x) { return x.count > 0 && x.expense > 0; });
      if (prev.length) {
        var avg = prev.reduce(function (a, x) { return a + x.expense; }, 0) / prev.length;
        var frac = isCurrent ? daysBetween(r[0], today) / daysBetween(r[0], r[1]) : 1;
        var expected = avg * frac;
        if (s.expense > expected * 1.25 && s.expense - expected >= 1000) out.push({ level: 'warn', text: 'Stai spendendo più dei mesi precedenti: ' + fmt(s.expense) + ' contro circa ' + fmt(Math.round(expected)) + ' attesi.' });
      }
    }
    if (b.saveMonth > 0) {
      if (isPast && s.saving < b.saveMonth) out.push({ level: 'warn', text: 'Hai risparmiato ' + fmt(s.saving) + ', meno dell\'obiettivo di ' + fmt(b.saveMonth) + '.' });
    }
    return out;
  }
  function savingGoalProgress(txs, budget, key, year, today) {
    var m = monthSummary(txs, key), y = yearStats(txs, 0, year);
    return { monthSaved: m.saving, monthGoal: budget.saveMonth || 0, yearSaved: y.saving, yearGoal: budget.saveYear || 0 };
  }

  /* ---------- categorie automatiche ---------- */
  function stripAcc(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function normDesc(s) { return stripAcc(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
  function normLearn(s) { return normDesc(s).split(' ').filter(function (w) { return w && !/\d/.test(w); }).join(' '); }

  var OUT_RULES = [
    [/\b(eni|esso|q8|tamoil|ip|shell|agip|api)\b|carburant|benzin|diesel|distributore|self service/, 'Carburante'],
    [/pedaggio|telepass|autostrad|parcheggio|\baci\b|bollo auto/, 'Automobile'],
    [/officina|gommista|meccanic|revision|carrozzer/, 'Manutenzione'],
    [/assicur|unipol|generali|\baxa\b|allianz|polizza|zurich|vittoria/, 'Assicurazione'],
    [/farmaci|parafarmaci/, 'Farmacia'],
    [/medic|dentist|ospedal|clinica|\basl\b|ambulatorio|analisi|oculist/, 'Salute'],
    [/netflix|spotify|prime video|amazon prime|disney|dazn|youtube|icloud|google one|abbonament|apple com bill|nowtv|now tv/, 'Abbonamenti'],
    [/\b(tim|vodafone|windtre|wind tre|iliad|fastweb|kena|ho mobile|poste mobile|postemobile)\b|telefon|ricarica/, 'Telefono'],
    [/\b(enel|a2a|hera|acea|iren|edison|sorgenia|plenitude)\b|bolletta|\bluce\b|\bgas\b|acqua|\btari\b|utenz/, 'Bollette'],
    [/affitto|mutuo|canone locazione|locazione|condomini/, 'Affitto e mutuo'],
    [/supermerc|\b(coop|conad|esselunga|carrefour|lidl|eurospin|md|pam|aldi|despar|famila|iper|bennet|tigros|penny)\b/, 'Supermercato'],
    [/ristorant|trattoria|pizzeria|osteria|sushi|mcdonald|burger|kfc|just eat|deliveroo|glovo|paninoteca|kebab/, 'Ristoranti'],
    [/\bbar\b|caffe|pasticceria|gelateria|starbucks/, 'Bar'],
    [/trenitalia|\bitalo\b|ryanair|easyjet|alitalia|ita airways|flixbus|volo|aeroporto/, 'Viaggi'],
    [/booking|airbnb|hotel|resort|b&b|villaggio/, 'Vacanze'],
    [/zara|h&m|hm |decathlon|zalando|abbigliament|nike|adidas|oviesse|primark|calzedonia|intimissimi|scarpe/, 'Abbigliamento'],
    [/cinema|teatro|concert|ticketone|steam|playstation|nintendo|palestra|\bgym\b|museo|discoteca/, 'Svago'],
    [/leroy|brico|ikea|casa|mobili|ferramenta/, 'Casa'],
    [/amazon|ebay|aliexpress|mediaworld|unieuro|shein|temu|paypal|\bshop\b/, 'Shopping']
  ];
  var IN_RULES = [
    [/stipendio|emolument|salary|retribuz|cedolino/, 'Stipendio'],
    [/straordinar/, 'Straordinari'],
    [/bonus|premio|gratifica|tredicesima|quattordicesima/, 'Bonus'],
    [/rimbors|storno|refund|chargeback|restituz/, 'Rimborsi'],
    [/vendita|vinted|subito|ebay/, 'Vendite'],
    [/regalo|auguri/, 'Regali'],
    [/bonifico|accredito|sepa|bonif\b|giroconto/, 'Bonifici ricevuti']
  ];
  function buildLearnMap(existing) {
    var m = {};
    (existing || []).forEach(function (t) {
      if (t.refund) return;
      var k = t.type + '|' + normLearn(t.bank || t.description);
      if (k.length > 5) m[k] = t.category;
    });
    return m;
  }
  function suggestCategory(desc, type, learnMap) {
    var n = normDesc(desc);
    if (learnMap) { var k = type + '|' + normLearn(desc); if (k.length > 5 && learnMap[k]) return learnMap[k]; }
    var rules = type === 'in' ? IN_RULES : OUT_RULES;
    for (var i = 0; i < rules.length; i++) if (rules[i][0].test(n)) return rules[i][1];
    return type === 'in' ? 'Altre entrate' : 'Altro';
  }

  /* ---------- importazione estratti conto ---------- */
  function detectDelimiter(text) {
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); }).slice(0, 12);
    var c = { ';': 0, ',': 0, '\t': 0, '|': 0 };
    lines.forEach(function (l) { var q = false; for (var i = 0; i < l.length; i++) { var ch = l[i]; if (ch === '"') q = !q; else if (!q && ch in c) c[ch]++; } });
    var best = ';', n = -1;
    [';', '\t', '|', ','].forEach(function (d) { if (c[d] > n) { n = c[d]; best = d; } });
    return best;
  }
  function parseCSV(text, delim) {
    text = String(text || '').replace(/^﻿/, '');
    delim = delim || detectDelimiter(text);
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function normH(s) { return stripAcc(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function mapRows(rows) {
    var hIdx = -1;
    for (var i = 0; i < Math.min(rows.length, 40) && hIdx < 0; i++) {
      var h = rows[i].map(normH);
      if (h.some(function (x) { return /\bdata\b|\bdate\b/.test(x); }) && h.some(function (x) { return /importo|amount|\bdare\b|\bavere\b|entrate|uscite|addebit|accredit|debit|credit|valore/.test(x); })) hIdx = i;
    }
    var head = hIdx >= 0 ? rows[hIdx].map(normH) : [];
    var body = rows.slice(hIdx + 1);
    var ncol = rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0);
    function find(re, not) { var o = []; head.forEach(function (x, i) { if (re.test(x) && !(not && not.test(x))) o.push(i); }); return o; }
    var dateCol = -1, descCols = [], amountCol = -1, debitCol = -1, creditCol = -1;
    if (hIdx >= 0) {
      var dc = find(/\bdata\b|\bdate\b/);
      var pref = dc.filter(function (i) { return /operazione|contabile|movimento|registrazione/.test(head[i]); })[0];
      dateCol = pref != null ? pref : (dc.filter(function (i) { return !/valuta/.test(head[i]); })[0]);
      if (dateCol == null) dateCol = dc[0];
      descCols = find(/descrizion|causale|dettagl|description|motivaz|narrative|memo|beneficiar|operazione$/).filter(function (i) { return i !== dateCol; }).slice(0, 2);
      debitCol = find(/\bdare\b|uscit|addebit|debit|prelievi|spese/, /saldo/)[0]; if (debitCol == null) debitCol = -1;
      creditCol = find(/\bavere\b|entrat|accredit|credit|versament|incass/, /saldo/)[0]; if (creditCol == null) creditCol = -1;
      amountCol = find(/importo|amount|^valore|^totale/, /saldo|balance|valuta/)[0]; if (amountCol == null) amountCol = -1;
    }
    // riconoscimento dal contenuto quando mancano le intestazioni
    function score(col, fn) { var n = 0, tot = 0; body.slice(0, 60).forEach(function (r) { if (r[col] != null && String(r[col]).trim() !== '') { tot++; if (fn(r[col])) n++; } }); return tot ? n / tot : 0; }
    if (dateCol == null || dateCol < 0) {
      var bs = 0; for (var c = 0; c < ncol; c++) { var sc = score(c, function (v) { return !!parseDateLoose(v); }); if (sc > bs + 0.0001) { bs = sc; dateCol = c; } }
      if (bs < 0.6) dateCol = -1;
    }
    if (dateCol < 0) return { rows: [], skipped: rows.length, error: 'Non riesco a riconoscere la colonna delle date.' };
    var useDC = debitCol >= 0 && creditCol >= 0;
    if (!useDC && amountCol < 0) {
      var ba = 0; for (var c2 = 0; c2 < ncol; c2++) {
        if (c2 === dateCol || (head[c2] && /saldo|balance/.test(head[c2]))) continue;
        var sa = score(c2, function (v) { var p = parseAmount(v); return p != null && /\d[,.]\d/.test(String(v)); });
        if (sa > ba + 0.0001) { ba = sa; amountCol = c2; }
      }
      if (ba < 0.6) return { rows: [], skipped: rows.length, error: 'Non riesco a riconoscere la colonna degli importi.' };
    }
    if (!descCols.length) {
      var bl = -1, bi = -1; for (var c3 = 0; c3 < ncol; c3++) {
        if (c3 === dateCol || c3 === amountCol || c3 === debitCol || c3 === creditCol) continue;
        var len = 0; body.slice(0, 40).forEach(function (r) { if (r[c3] && parseAmount(r[c3]) == null && !parseDateLoose(r[c3])) len += String(r[c3]).length; });
        if (len > bl) { bl = len; bi = c3; }
      }
      if (bi >= 0) descCols = [bi];
    }
    var out = [], skipped = 0;
    body.forEach(function (r) {
      var date = parseDateLoose(r[dateCol]);
      if (!date) { skipped++; return; }
      var type, amount;
      if (useDC) {
        var d = parseAmount(r[debitCol]), cr = parseAmount(r[creditCol]);
        if (d) { type = 'out'; amount = Math.abs(d); } else if (cr) { type = 'in'; amount = Math.abs(cr); } else { skipped++; return; }
      } else {
        var v = parseAmount(r[amountCol]);
        if (!v) { skipped++; return; }
        type = v < 0 ? 'out' : 'in'; amount = Math.abs(v);
      }
      var seen = {}, desc = descCols.map(function (i) { return String(r[i] == null ? '' : r[i]).replace(/\s+/g, ' ').trim(); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }).join(' - ');
      out.push({ date: date, type: type, amount: amount, description: desc, doubt: desc ? null : 'Descrizione mancante' });
    });
    return { rows: out, skipped: skipped };
  }

  // Testo estratto da un PDF (una riga di testo per voce)
  var AMT_RE = /([-+−])?(\d+(?:\.\d{3})*,\d{2})(?!\d)(-)?/g;
  var OUT_KW = /pagament|acquist|prelievo|addebit|commission|bollo|canone|\bpos\b|utenza|\brata\b|\bmav\b|bolletta|imposta|spesa|carta/;
  var IN_KW = /accredit|stipendio|a vostro favore|versament|rimbors|emolument|incasso|storno|bonifico ricevuto/;
  function parseStatementLines(lines) {
    var rows = [], skipped = 0, last = null;
    lines.forEach(function (raw) {
      var line = String(raw).replace(/\s+/g, ' ').trim();
      if (!line) return;
      var m = line.match(/^(\d{1,2}[\/.\-]\d{1,2}[\/.\-](?:\d{4}|\d{2}))\b\s*(.*)$/);
      if (!m) {
        if (last && last.description.length < 100 && !/\d,\d{2}/.test(line) && !/pagina|saldo|totale|iban|estratto|data\b/i.test(line) && line.length < 70) last.description += ' ' + line;
        return;
      }
      var date = parseDateLoose(m[1]); var rest = m[2];
      var m2 = rest.match(/^(\d{1,2}[\/.\-]\d{1,2}[\/.\-](?:\d{4}|\d{2}))\b\s*(.*)$/); if (m2) rest = m2[2];
      var amts = [], a; AMT_RE.lastIndex = 0;
      while ((a = AMT_RE.exec(rest))) amts.push({ sign: a[1] || (a[3] ? '-' : ''), val: parseAmount(a[2]), idx: a.index, len: a[0].length });
      if (!date || !amts.length) { skipped++; last = null; return; }
      var main = amts[0], desc = rest;
      amts.slice().reverse().forEach(function (x) { desc = desc.slice(0, x.idx) + ' ' + desc.slice(x.idx + x.len); });
      desc = desc.replace(/\s+/g, ' ').trim();
      var low = stripAcc(desc), type, doubt = null;
      if (main.sign === '-' || main.sign === '−') type = 'out';
      else if (main.sign === '+') type = 'in';
      else {
        var o = OUT_KW.test(low), i = IN_KW.test(low);
        if (o && !i) type = 'out'; else if (i && !o) type = 'in'; else { type = 'out'; doubt = 'Segno incerto: controlla se è entrata o uscita'; }
      }
      if (amts.length > 1 && !doubt) doubt = 'Più importi sulla riga: controlla che non sia il saldo';
      if (!main.val) { skipped++; last = null; return; }
      last = { date: date, type: type, amount: main.val, description: desc, doubt: doubt };
      rows.push(last);
    });
    return { rows: rows, skipped: skipped };
  }

  function parseStatement(text) {
    var rows = parseCSV(text);
    return mapRows(rows);
  }

  // Duplicati: confronto "a quantità" (due caffè uguali nello stesso giorno restano validi, ma ricaricare lo stesso file no)
  function strongKey(r) { return r.date + '|' + r.type + '|' + r.amount + '|' + normDesc(r.bank || r.description); }
  function weakKey(r) { return r.date + '|' + r.type + '|' + r.amount; }
  function markDuplicates(rows, existing) {
    var strong = {}, weak = {};
    existing.forEach(function (t) { if (t.refund && false) return; var k = strongKey(t), w = weakKey(t); strong[k] = (strong[k] || 0) + 1; weak[w] = (weak[w] || 0) + 1; });
    rows.forEach(function (r) {
      var k = strongKey(r), w = weakKey(r);
      if (strong[k] > 0) { strong[k]--; weak[w]--; r.dup = 'sure'; }
      else if (weak[w] > 0) { weak[w]--; r.dup = 'maybe'; }
      else r.dup = null;
    });
    return rows;
  }
  function prepareImport(rows, existing) {
    var lm = buildLearnMap(existing);
    rows.forEach(function (r, i) {
      r.idx = i; r.bank = r.description;
      r.category = suggestCategory(r.description, r.type, lm);
    });
    markDuplicates(rows, existing);
    rows.forEach(function (r) { r.selected = !r.doubt && !r.dup; });
    return rows;
  }
  function importSummary(rows) {
    var s = { total: rows.length, selected: 0, income: 0, expense: 0, duplicates: 0, maybeDuplicates: 0, doubts: 0 };
    rows.forEach(function (r) {
      if (r.dup === 'sure') s.duplicates++; else if (r.dup === 'maybe') s.maybeDuplicates++;
      if (r.doubt) s.doubts++;
      if (r.selected) { s.selected++; if (r.type === 'in') s.income += r.amount; else s.expense += r.amount; }
    });
    return s;
  }
  function commitImport(state, groupId, rows) {
    var added = 0;
    rows.forEach(function (r) {
      if (!r.selected) return;
      addTx(state, { groupId: groupId, type: r.type, amount: r.amount, date: r.date, category: r.category, description: r.description, bank: r.bank, method: r.type === 'out' ? 'Carta' : '' });
      added++;
    });
    return added;
  }

  /* ---------- esportazione / backup / ripristino ---------- */
  function csvCell(v) { v = String(v == null ? '' : v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCSV(state, groupId) {
    var heads = ['Gruppo', 'Data', 'Tipo', 'Categoria', 'Descrizione', 'Importo', 'Metodo', 'Note', 'Rimborso'];
    var g = getGroup(state, groupId);
    var lines = [heads.join(';')];
    searchTxs(forGroup(state, groupId), {}).reverse().forEach(function (t) {
      lines.push([g.name, fmtDate(t.date), t.type === 'in' ? 'Entrata' : 'Uscita', t.category, t.description, centsToInput(t.type === 'out' ? -t.amount : t.amount), t.method, t.note, t.refund ? 'Sì' : ''].map(csvCell).join(';'));
    });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }
  function makeBackup(state) {
    var data = JSON.parse(JSON.stringify({ groups: state.groups, categories: state.categories, txs: state.txs, budgets: state.budgets }));
    return { app: 'MoneyControlAI', version: 1, exportedAt: new Date().toISOString(), data: data };
  }
  function validateBackup(o) {
    if (!o || o.app !== 'MoneyControlAI' || !o.data || !Array.isArray(o.data.groups) || !Array.isArray(o.data.txs)) throw new Error('Il file non è un backup valido di MoneyControl AI.');
    var d = o.data, ids = {}, groups = [], dropped = 0;
    d.groups.forEach(function (g) { if (g && g.id && g.name && !ids[g.id]) { ids[g.id] = 1; var ng = { id: String(g.id), name: String(g.name), initial: Number.isInteger(g.initial) ? g.initial : 0, startDay: (Number.isInteger(g.startDay) && g.startDay >= 1 && g.startDay <= 28) ? g.startDay : 1, createdAt: g.createdAt || 0 };
      if (g.carry === true) ng.carry = true;
      if (g.archived === true) ng.archived = true;
      groups.push(ng); } });
    if (!groups.length) throw new Error('Il backup non contiene gruppi.');
    var txs = [], seen = {};
    d.txs.forEach(function (t) {
      if (t && ids[t.groupId] && (t.type === 'in' || t.type === 'out') && Number.isInteger(t.amount) && t.amount > 0 && isISO(t.date) && t.category && t.id && !seen[t.id]) {
        seen[t.id] = 1;
        var c = { id: String(t.id), groupId: t.groupId, type: t.type, amount: t.amount, date: t.date, category: String(t.category), description: String(t.description || ''), note: String(t.note || ''), method: String(t.method || ''), refund: t.type === 'in' && !!t.refund, ts: t.ts || 0 };
        if (t.bank) c.bank = String(t.bank);
        txs.push(c);
      } else dropped++;
    });
    var cats = { in: IN_CATS.slice(), out: OUT_CATS.slice() };
    ['in', 'out'].forEach(function (k) { ((d.categories && d.categories[k]) || []).forEach(function (c) { if (typeof c === 'string' && c.trim() && !cats[k].some(function (x) { return x.toLowerCase() === c.toLowerCase(); })) cats[k].push(c); }); });
    txs.forEach(function (t) { var l = cats[t.type === 'in' && t.refund ? 'out' : t.type]; if (l.indexOf(t.category) === -1) l.push(t.category); });
    var budgets = {};
    groups.forEach(function (g) { var b = (d.budgets && d.budgets[g.id]) || {}; budgets[g.id] = { monthly: b.monthly | 0, categories: Object.assign({}, b.categories || {}), saveMonth: b.saveMonth | 0, saveYear: b.saveYear | 0 }; });
    return { groups: groups, categories: cats, txs: txs, budgets: budgets, dropped: dropped };
  }
  function restoreReplace(state, backup) {
    var v = validateBackup(backup);
    state.groups = v.groups; state.categories = v.categories; state.txs = v.txs; state.budgets = v.budgets;
    state.activeGroup = v.groups[0].id;
    return { groups: v.groups.length, txs: v.txs.length, dropped: v.dropped };
  }
  function restoreMerge(state, backup) {
    var v = validateBackup(backup), addedG = 0, addedT = 0;
    var gids = {}; state.groups.forEach(function (g) { gids[g.id] = 1; });
    v.groups.forEach(function (g) { if (!gids[g.id]) { state.groups.push(g); state.budgets[g.id] = v.budgets[g.id]; gids[g.id] = 1; addedG++; } });
    var tids = {}; state.txs.forEach(function (t) { tids[t.id] = 1; });
    v.txs.forEach(function (t) { if (!tids[t.id]) { state.txs.push(t); tids[t.id] = 1; addedT++; } });
    ['in', 'out'].forEach(function (k) { v.categories[k].forEach(function (c) { if (!state.categories[k].some(function (x) { return x.toLowerCase() === c.toLowerCase(); })) state.categories[k].push(c); }); });
    return { groups: addedG, txs: addedT, dropped: v.dropped };
  }

  var PALETTE = ['#2f6fed', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#22c55e', '#0ea5e9', '#f97316', '#64748b', '#a3e635', '#e879f9'];
  function colorFor(i) { return PALETTE[i % PALETTE.length]; }

  return {
    IN_CATS: IN_CATS, OUT_CATS: OUT_CATS, METHODS: METHODS, MONTHS_IT: MONTHS_IT,
    uid: uid, parseAmount: parseAmount, fmt: fmt, fmtPct: fmtPct, centsToInput: centsToInput,
    isISO: isISO, todayISO: todayISO, monthKey: monthKey, addMonths: addMonths, monthRange: monthRange, daysBetween: daysBetween, daysInMonth: daysInMonth,
    monthLabel: monthLabel, periodLabel: periodLabel, setStartDay: setStartDay, getStartDay: getStartDay, monthShort: monthShort, fmtDate: fmtDate, parseDateLoose: parseDateLoose,
    newState: newState, ensureDefaultGroup: ensureDefaultGroup, addGroup: addGroup, renameGroup: renameGroup, resetGroup: resetGroup, setInitial: setInitial, deleteGroup: deleteGroup, getGroup: getGroup, forGroup: forGroup, getBudget: getBudget, emptyBudget: emptyBudget,
    addTx: addTx, updateTx: updateTx, deleteTx: deleteTx, findTx: findTx, searchTxs: searchTxs, addCategory: addCategory, removeCategory: removeCategory,
    summarize: summarize, balanceAt: balanceAt, balanceFor: balanceFor, currentBalance: currentBalance, avgDaily: avgDaily, compare: compare, monthSummary: monthSummary, ytd: ytd, cumulativeSeries: cumulativeSeries, monthlySeries: monthlySeries, byCategory: byCategory, forecast: forecast, yearStats: yearStats,
    alerts: alerts, savingGoalProgress: savingGoalProgress,
    suggestCategory: suggestCategory, buildLearnMap: buildLearnMap, normDesc: normDesc,
    parseCSV: parseCSV, mapRows: mapRows, parseStatement: parseStatement, parseStatementLines: parseStatementLines, markDuplicates: markDuplicates, prepareImport: prepareImport, importSummary: importSummary, commitImport: commitImport,
    exportCSV: exportCSV, makeBackup: makeBackup, validateBackup: validateBackup, restoreReplace: restoreReplace, restoreMerge: restoreMerge, colorFor: colorFor
  };
});
