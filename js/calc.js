// Motor de cálculo: fechas, saldos, deudas y proyecciones.
// No toca la pantalla ni el almacenamiento, para poder probarlo solo.

export const COLS = ['cfg', 'sal', 'fixed', 'paid', 'moves', 'deps', 'debts', 'dpay', 'cats', 'fia', 'metas', 'aho', 'lims'];
// Historial de una categoría: compras de la más nueva a la más vieja y resumen por persona
// credit: compras que se deben o se debían (ver engine.credit); pueden no tener fecha
export function history(moves, cat, hoy, credit = []) {
  const list = [...Object.entries(moves).map(([id, m]) => ({ id, ...m })), ...credit].filter(m => m.kind === 'gasto' && m.cat === cat)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0)));
  const done = list.filter(m => m.date <= hoy), days = [...new Set(done.map(m => m.date).filter(Boolean))], people = new Map();
  for (const m of done) {
    const p = people.get(m.who || '') || { who: m.who || '', n: 0, total: 0, last: m.date };
    p.n++; p.total += m.amount; if (m.date > p.last) p.last = m.date;
    if (m.owed) p.owed = (p.owed || 0) + m.amount;
    people.set(p.who, p);
  }
  return {
    list, people: [...people.values()], owed: done.filter(m => m.owed).reduce((t, m) => t + m.amount, 0), last: days[0] || '', month: done.filter(m => m.date.slice(0, 7) === hoy.slice(0, 7)).reduce((t, m) => t + m.amount, 0),
    every: days.length > 1 ? Math.round(diff(days.at(-1), days[0]) / (days.length - 1)) : null,
  };
}
export const emptyState = () => Object.fromEntries(COLS.map(c => [c, {}]));

// ---------- Fechas (siempre texto AAAA-MM-DD, hora local) ----------
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const D = s => { const [y, m, d] = s.split('-'); return new Date(+y, m - 1, +d); };
export const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((D(b) - D(a)) / 864e5);
// Son funciones puras que se repiten miles de veces por cálculo: se recuerda cada resultado
const memo = (fn, key) => { const m = new Map(); return (...a) => { const k = key(...a); let v = m.get(k); if (v === undefined) m.set(k, v = fn(...a)); return v; }; };
// Día del mes; si el mes es más corto, usa su último día. m puede salirse de 0..11
export const at = memo((y, m, day) => iso(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()))), (y, m, day) => (y * 12 + m) * 32 + day);
// Si el día de pago cae sábado o domingo, el salario entra el viernes anterior
export const hab = memo(s => { const w = D(s).getDay(); return w === 6 ? add(s, -1) : w === 0 ? add(s, -2) : s; }, s => s);

export const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

// ---------- Montos ----------
export const money = n => (Math.round(n) < 0 ? '−' : '') + '₡' + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '.');
// "5.000" = cinco mil; "9,99" y "9.99" = decimales
export const num = s => {
  s = String(s).replace(/[^\d.,]/g, '');
  const m = s.match(/[.,](\d{1,2})$/);
  return +((m ? s.slice(0, -m[0].length) : s).replace(/\D/g, '') + (m ? '.' + m[1] : '')) || 0;
};
// Para rellenar campos sin perder los céntimos
export const fmtIn = n => {
  if (n === '' || n == null) return '';
  const [a, b] = (Math.round(n * 100) / 100).toString().split('.');
  return a.replace(/\B(?=(\d{3})+$)/g, '.') + (b ? ',' + b : '');
};

const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const EPS = 0.005; // medio céntimo

export function engine(S, hoy) {
  const c = { d1: 15, d2: 28, rate: 500, save: 0, cushion: 0, daily: '', ...S.cfg.main };
  const list = k => Object.entries(S[k] || {}).map(([id, v]) => ({ ...v, id }));
  const crc = f => (f.cur === 'USD' ? f.amount * c.rate : f.amount);
  const fixed = list('fixed'), debts = list('debts');

  // ---------- Periodos: de un día de pago al siguiente ----------
  const payday = (y, m, k) => {
    const nom = at(y, m, k === 1 ? c.d1 : c.d2);
    return { nom, k, start: S.deps[nom]?.date || hab(nom) };
  };
  const P = (() => {
    const t = D(hoy), y = t.getFullYear(), m = t.getMonth();
    const firsts = [S.cfg.main?.bal?.date, ...Object.keys(S.sal), ...fixed.map(f => f.created), ...debts.map(d => d.from || d.created)].filter(Boolean).sort();
    const f = firsts.length ? D(firsts[0]) : t;
    const back = Math.max(14, (y - f.getFullYear()) * 12 + m - f.getMonth() + 1);
    const o = [];
    for (let i = -back; i <= 16; i++) for (const k of [1, 2]) o.push(payday(y, m + i, k));
    o.sort((a, b) => (a.nom < b.nom ? -1 : 1));
    o.forEach((p, i) => (p.end = o[i + 1]?.start));
    o.pop();
    return o;
  })();
  const i0 = P.findIndex(p => p.start <= hoy && hoy < p.end);
  const cur = P[i0];

  const salary = p => {
    const k = Object.keys(S.sal).sort(), e = k.filter(x => x <= p.nom).pop() || k[0];
    return e ? S.sal[e][p.k === 1 ? 'a' : 'b'] || 0 : 0;
  };

  // ---------- Punto de partida del saldo ----------
  // Con saldo corregido: ese monto. Sin él: cero justo antes del primer salario registrado.
  const A = c.bal || (() => {
    const k = Object.keys(S.sal).sort()[0];
    const p = (k && P.find(q => q.nom >= k)) || cur;
    return { date: p.start, at: -1, amount: 0, saved: 0, funds: {}, salIn: false };
  })();
  // Lo anterior al punto de partida ya está dentro del saldo
  const counts = r => r.date > A.date || (r.date === A.date && (r.at || 0) > A.at);
  const salCounts = p => {
    if (p.start !== A.date) return p.start > A.date;
    return !A.salIn || (S.deps[p.nom]?.at || 0) > A.at;
  };

  // ---------- Gastos fijos ----------
  const inSpan = (f, d) => (!f.from || d >= f.from) && (!f.to || d <= f.to);
  // La clave usa el mes, no el día: cambiar el día no borra que ya se pagó
  function occFixed(f, p) {
    if (f.freq === 'semanal') return []; // no se marca como pagado: ver routine
    const o = [], push = (date, key) => {
      if (date < p.start || date >= p.end) return;
      if (f.freq !== 'unico' && date < f.created && !S.paid[key]) return;
      o.push({ f, id: f.id, name: f.name, date, key, amount: crc(f) });
    };
    if (f.freq === 'quincenal') { if (inSpan(f, p.nom)) push(p.start, `${f.id}_${p.nom.slice(0, 7)}-${p.k}`); }
    else if (f.freq === 'unico') push(f.date, `${f.id}_u`);
    else {
      const a = D(p.start);
      for (let i = 0; i < 3; i++) {
        const d = at(a.getFullYear(), a.getMonth() + i, f.day);
        if (f.freq === 'anual') { if (D(d).getMonth() === f.month) push(d, `${f.id}_${d.slice(0, 4)}`); }
        else if (inSpan(f, d)) push(d, `${f.id}_${d.slice(0, 7)}`);
      }
    }
    return o;
  }

  // ---------- Deudas ----------
  const debtPays = d => [
    ...Object.entries(S.paid).filter(([, v]) => v.debt === d.id).map(([id, v]) => ({ ...v, id, col: 'paid' })),
    ...list('dpay').filter(v => v.debt === d.id).map(v => ({ ...v, col: 'dpay' })),
  ].sort((a, b) => byDate(a, b) || (a.at || 0) - (b.at || 0));
  // Saldo escrito por la persona menos el capital pagado después de escribirlo
  // En una cuenta de fiado, además, lo apuntado después suma
  const fresh = (d, v) => (v.at || 0) > (d.balAt || 0);
  const charges = d => list('fia').filter(v => v.debt === d.id);
  const debtBal = d => Math.max(0, d.bal + sum(charges(d).filter(v => fresh(d, v)), v => v.amount) - sum(debtPays(d).filter(v => fresh(d, v)), v => v.cap || 0));
  // Desde cuándo se debe algo: las fechas de pago en que la cuenta estaba en cero no cuentan como vencidas
  function owedSince(d) {
    let bal = d.bal, since = d.created;
    const ev = [...charges(d).map(v => ({ ...v, n: v.amount })), ...debtPays(d).map(v => ({ ...v, n: -(v.cap || 0) }))].filter(v => fresh(d, v))
      .sort((a, b) => byDate(a, b) || (a.at || 0) - (b.at || 0));
    // Una compra vieja anotada hoy se paga en la próxima fecha, no nace vencida
    for (const v of ev) {
      if (bal <= EPS && v.n > 0) { const noted = iso(new Date(v.at || 0)); since = noted > v.date ? noted : v.date; }
      bal += v.n;
    }
    return since;
  }
  // Lo apuntado y lo pagado, mes por mes, del más nuevo al más viejo
  function ledger(d) {
    const months = new Map();
    for (const v of [...charges(d).map(v => ({ ...v, type: 'compra' })), ...debtPays(d).map(v => ({ ...v, type: 'pago' }))].sort((a, b) => byDate(b, a) || (b.at || 0) - (a.at || 0))) {
      const k = v.date.slice(0, 7), m = months.get(k) || { month: k, charged: 0, paid: 0, items: [] };
      if (v.type === 'compra') m.charged += v.amount; else m.paid += v.cap || 0;
      m.items.push(v); months.set(k, m);
    }
    return [...months.values()];
  }

  function* dueDates(d) {
    const start = d.from || d.created, s = D(start);
    for (let i = 0; i < 1200; i++) {
      const y = s.getFullYear(), m = s.getMonth() + i;
      if (d.freq === 'quincenal') {
        for (const k of [1, 2]) {
          const p = payday(y, m, k);
          if (p.nom >= start) yield { date: p.start, key: `${d.id}_${p.nom.slice(0, 7)}-${p.k}` };
        }
      } else {
        const date = at(y, m, d.day);
        if (date >= start) yield { date, key: `${d.id}_${date.slice(0, 7)}` };
      }
    }
  }

  // Tabla de pagos desde hoy. extra: { once, date, each } en la moneda de la deuda
  function plan(d, extra = {}) {
    let bal = debtBal(d);
    const start = bal, rows = [], r = (d.rate || 0) / 100 / (d.freq === 'quincenal' ? 24 : 12);
    const ins = d.ins || 0, each = extra.each || 0;
    const planned = fixed.filter(f => f.debt === d.id && f.freq === 'unico' && !S.paid[`${f.id}_u`]).map(f => ({ date: f.date, amount: toDebt(d, crc(f)) }));
    if (extra.once) planned.push({ date: extra.date || hoy, amount: extra.once });
    planned.sort(byDate);
    const applyUntil = date => {
      while (planned.length && bal > EPS && (date == null || planned[0].date <= date)) {
        const x = planned.shift(), cap = Math.min(bal, x.amount);
        bal -= cap;
        rows.push({ type: 'abono', date: x.date, pay: cap, int: 0, ins: 0, cap, bal });
      }
    };
    let never = false;
    // El fiado se paga completo en la próxima fecha
    const tab = d.kind === 'fiado', cuota = tab ? (d.auto ? bal : 0) : d.cuota, since = tab ? owedSince(d) : '';
    if (cuota > 0 && bal > EPS) {
      let done = false;
      for (const due of dueDates(tab ? { ...d, from: since } : d)) {
        if (S.paid[due.key] || (tab && due.date <= since)) continue;
        applyUntil(due.date);
        if (bal <= EPS) { done = true; break; }
        const int = bal * r;
        let cap = cuota - ins - int;
        if (cap + each <= EPS && !planned.length) break;
        cap = Math.min(bal, cap + each);
        bal -= cap;
        if (bal < EPS) bal = 0;
        rows.push({ type: 'cuota', ...due, pay: cap + int + ins, int, ins, cap, bal });
        if (bal === 0) { done = true; break; }
      }
      never = !done;
    } else applyUntil(null);
    const open = bal > EPS;
    return {
      rows, start, never, end: open || never ? null : rows.at(-1)?.date || null,
      count: rows.filter(x => x.type === 'cuota').length, interest: sum(rows, x => x.int), total: sum(rows, x => x.pay), left: bal,
    };
  }
  const toCrc = (d, n) => (d.cur === 'USD' ? n * c.rate : n);
  const toDebt = (d, n) => (d.cur === 'USD' ? n / c.rate : n);
  const plans = new Map(debts.map(d => [d.id, plan(d)]));
  const occDebt = (d, p) => [
    ...plans.get(d.id).rows.filter(x => x.type === 'cuota' && x.date >= p.start && x.date < p.end)
      .map(x => ({ d, id: d.id, name: d.name, date: x.date, key: x.key, amount: toCrc(d, x.pay), cap: x.cap, int: x.int })),
    ...debtPays(d).filter(v => v.col === 'paid' && v.cuota && v.due >= p.start && v.due < p.end)
      .map(v => ({ d, id: d.id, name: d.name, date: v.due, key: v.id, amount: v.amount })),
  ];

  // ---------- Metas de ahorro ----------
  // Lo apartado sigue en la cuenta, pero no está libre. Una meta comprada ya no aparta nada.
  const goals = list('metas');
  const goalSaved = g => Math.max(0, sum(Object.values(S.paid).filter(v => v.meta === g.id), v => v.amount) + sum(list('aho').filter(v => v.meta === g.id), v => v.amount));
  const goalTotal = sum(goals.filter(g => !g.done), goalSaved);
  // Aportes pendientes: uno por salario desde esta quincena. Lo que no se apartó antes no queda vencido.
  function goalPlan(g) {
    const rows = [], t = D(hoy);
    let left = g.price - goalSaved(g);
    if (g.done || !(g.each > 0) || left <= EPS) return rows;
    if (left / g.each > 480) return rows;
    for (let i = -1; left > EPS && i < 260; i++) for (const k of [1, 2]) {
      const p = payday(t.getFullYear(), t.getMonth() + i, k), key = `${g.id}_${p.nom.slice(0, 7)}-${k}`;
      if (p.nom < cur.nom || p.start < g.created || S.paid[key] || left <= EPS) continue;
      const amount = Math.min(g.each, left);
      left -= amount;
      rows.push({ g, id: g.id, name: g.name, date: p.start, key, amount });
    }
    return rows;
  }
  // Una meta sin empezar (sin "on") es solo una simulación: no entra en Pagos ni en las quincenas
  const goalRows = new Map(goals.map(g => [g.id, goalPlan(g)]));
  const occGoal = (g, p) => g.done ? [] : [
    ...(g.on ? goalRows.get(g.id) : []).filter(x => x.date >= p.start && x.date < p.end),
    ...Object.entries(S.paid).filter(([, v]) => v.meta === g.id && v.due >= p.start && v.due < p.end).map(([key, v]) => ({ g, id: g.id, name: g.name, date: v.due, key, amount: v.amount })),
  ];
  // Cuántos salarios hay desde uno dado hasta una fecha
  function paydays(from, to) {
    const t = D(from);
    let n = 0;
    for (let i = 0; i < 480; i++) for (const k of [1, 2]) {
      const p = payday(t.getFullYear(), t.getMonth() + i, k);
      if (p.start > to) return n;
      if (p.nom >= from) n++;
    }
    return n;
  }

  // ---------- Compras que se pagan después ----------
  // Son pagos únicos con categoría: aparecen en el historial, pero solo restan plata al pagarlos
  const credit = fixed.filter(f => f.cat && f.freq === 'unico').map(f => {
    const pay = S.paid[`${f.id}_u`];
    return { id: f.id, fix: true, kind: 'gasto', cat: f.cat, who: f.who || '', note: f.note || '', date: f.bought || '', due: f.date, amount: pay ? pay.amount : crc(f), owed: !pay, paidOn: pay?.date, key: `${f.id}_u`, at: f.at };
  });

  // ---------- Compromisos ----------
  const occs = p => [...fixed.flatMap(f => occFixed(f, p)), ...debts.flatMap(d => occDebt(d, p)), ...goals.flatMap(g => occGoal(g, p))].sort(byDate);
  const isPaid = o => !!S.paid[o.key];
  const val = o => S.paid[o.key]?.amount ?? o.amount;
  // Todo lo vencido sin pagar, sin importar cuántas quincenas lleve
  const late = P.slice(0, i0).flatMap(occs).filter(o => !isPaid(o) && !o.g);
  // Registro que se guarda al marcar un pago
  function payRec(o, now) {
    const r = { amount: o.amount, date: hoy, at: now, due: o.date, name: o.name };
    if (o.g) r.meta = o.g.id;
    else if (o.d) Object.assign(r, { debt: o.d.id, cuota: true, cap: o.cap, int: o.int });
    else if (o.f.debt && S.debts[o.f.debt]) {
      const d = { ...S.debts[o.f.debt], id: o.f.debt };
      Object.assign(r, { debt: d.id, cap: Math.min(debtBal(d), toDebt(d, o.amount)) });
    }
    return r;
  }

  // ---------- Apartado para pagos anuales ----------
  const annual = fixed.filter(f => f.freq === 'anual');
  function contribution(f, j, fund) {
    const p = P[j];
    if (p.end <= f.created) return 0;
    let y = D(p.start).getFullYear(), due;
    for (;; y++) {
      due = at(y, f.month, f.day);
      const pd = S.paid[`${f.id}_${y}`];
      if (due >= p.start && due >= f.created && !(pd && pd.date < p.start)) break;
    }
    const n = P.filter((q, x) => x >= j && q.start <= due).length;
    return Math.max(0, (crc(f) - fund) / Math.max(1, n));
  }

  // ---------- Saldo a hoy ----------
  // Lo que todavía no han pagado no es dinero: queda fuera de todos los cálculos
  const moves = list('moves').filter(m => !m.pending), owedToMe = list('moves').filter(m => m.pending).sort(byDate), sign = m => (m.kind === 'ingreso' ? 1 : -1) * m.amount;
  const passed = P.map((p, j) => ({ p, j })).filter(({ p }) => p.start <= hoy && salCounts(p));
  const cash = A.amount + sum(passed, ({ p }) => salary(p))
    + sum(moves.filter(m => m.date <= hoy && counts(m)), sign)
    - sum(Object.values(S.paid).filter(v => !v.meta && counts(v)), v => v.amount)
    - sum(Object.values(S.dpay).filter(counts), v => v.amount);
  const saved = (A.saved || 0) + sum(passed, ({ p }) => salary(p) * c.save / 100);
  const funds = {}, contribNow = {};
  for (const f of annual) {
    let fund = A.funds?.[f.id] || 0;
    const pays = Object.entries(S.paid).filter(([k, v]) => k.startsWith(f.id + '_') && counts(v)).map(([, v]) => v).sort(byDate);
    for (const { p, j } of passed) {
      while (pays.length && pays[0].date < p.start) { fund = 0; pays.shift(); }
      const x = contribution(f, j, fund);
      fund += x;
      if (j === i0) contribNow[f.id] = x;
    }
    if (pays.length) fund = 0;
    funds[f.id] = fund;
  }
  const fundTotal = sum(Object.values(funds), x => x);

  // ---------- Gastos por día de la semana ----------
  // Se aparta lo de los días que faltan. Lo anotado ese día en la misma categoría lo reemplaza;
  // si el día pasa sin gastar, deja de restarse solo.
  const weekly = fixed.filter(f => f.freq === 'semanal');
  function routine(p) {
    let total = 0;
    if (weekly.length) for (let d = p.start > hoy ? p.start : hoy; d < p.end; d = add(d, 1)) {
      const need = new Map(), w = D(d).getDay();
      for (const f of weekly) if (f.days.includes(w) && inSpan(f, d)) need.set(f.cat, (need.get(f.cat) || 0) + crc(f));
      for (const [cat, n] of need) total += Math.max(0, n - sum(moves.filter(m => m.date === d && m.kind !== 'ingreso' && m.cat === cat), m => m.amount));
    }
    return total;
  }

  const now = (() => {
    const p = cur, here = occs(p), pend = [...late, ...here.filter(o => !isPaid(o))];
    const left = { ...funds };
    const net = o => {
      if (o.f?.freq !== 'anual') return o.amount;
      const cover = Math.min(left[o.f.id] || 0, o.amount);
      left[o.f.id] -= cover;
      return o.amount - cover;
    };
    const pending = sum(pend, net);
    const mv = moves.filter(m => m.date >= p.start && m.date < p.end), future = sum(mv.filter(m => m.date > hoy), sign);
    const trips = routine(p), free = cash - saved - fundTotal - goalTotal - pending + future - trips;
    // Desglose de esta quincena; "antes" es lo que venía de la anterior o del saldo corregido
    const inside = r => r.date >= p.start && counts(r), live = mv.filter(m => m.date > hoy || counts(m));
    const sal = salCounts(p) ? salary(p) : 0;
    const extra = sum(live.filter(m => m.kind === 'ingreso'), m => m.amount);
    const spend = sum(live.filter(m => m.kind !== 'ingreso'), m => m.amount);
    const paidHere = Object.entries(S.paid).filter(([k, v]) => !v.meta && inside(v) && (v.due || v.date) >= p.start && !annual.some(f => k.startsWith(f.id + '_')));
    const fix = sum(here.filter(o => !isPaid(o) && !o.g && o.f?.freq !== 'anual'), o => o.amount) + sum(paidHere, ([, v]) => v.amount)
      + sum(Object.values(S.dpay).filter(inside), v => v.amount);
    const isDebt = o => !!o.d || !!S.debts[o.f?.debt];
    const debt = sum(here.filter(o => !isPaid(o) && isDebt(o)), o => o.amount) + sum(paidHere.filter(([, v]) => v.debt), ([, v]) => v.amount)
      + sum(Object.values(S.dpay).filter(inside), v => v.amount);
    const open = v => goals.some(g => g.id === v.meta && !g.done);
    const goal = sum(here.filter(o => o.g && !isPaid(o)), o => o.amount) + sum(Object.values(S.paid).filter(v => open(v) && inside(v)), v => v.amount) + sum(list('aho').filter(v => open(v) && inside(v)), v => v.amount);
    // Todo lo que entró y salió en la quincena, aunque el saldo se haya corregido después
    const inNow = v => v.date >= p.start && v.date <= hoy;
    const into = salary(p) + sum(moves.filter(m => m.kind === 'ingreso' && inNow(m)), m => m.amount);
    const out = sum(moves.filter(m => m.kind !== 'ingreso' && inNow(m)), m => m.amount) + sum(Object.values(S.paid).filter(v => !v.meta && inNow(v)), v => v.amount) + sum(Object.values(S.dpay).filter(inNow), v => v.amount);
    const save = sal * c.save / 100, res = sum(Object.values(contribNow), x => x) + goal;
    return { p, free, trips, into, out, pending, sal, extra, spend, fix, debt, save, res, carry: free + trips - (sal + extra - spend - fix - save - res), occs: [...late, ...here], mv, reserveLeft: left };
  })();

  // ---------- Gasto diario ----------
  // Escrito a mano, o promedio de hasta 3 quincenas completas (mínimo 2)
  const daily = (() => {
    if (c.daily !== '' && c.daily != null) return { value: +c.daily, auto: false };
    // Lo que ya se aparta por día de la semana no entra otra vez en el promedio
    const g = moves.filter(m => m.kind !== 'ingreso' && !weekly.some(f => f.cat === m.cat)).sort(byDate);
    if (!g.length) return null;
    const full = P.slice(0, i0).filter(p => p.start > g[0].date).slice(-3);
    if (full.length < 2) return null;
    const total = sum(g.filter(m => !m.once && m.date >= full[0].start && m.date < full.at(-1).end), m => m.amount);
    return { value: total / diff(full[0].start, full.at(-1).end), auto: true };
  })();

  // ---------- Proyección: esta quincena y las n siguientes ----------
  function project(n = 3, { daily: day = daily?.value || 0, extra = [] } = {}) {
    const left = { ...now.reserveLeft }, out = [];
    const cost = p => sum(extra.filter(x => (x.date < hoy ? hoy : x.date) >= p.start && (x.date < hoy ? hoy : x.date) < p.end), x => x.amount);
    let free = now.free - day * diff(hoy, cur.end) - cost(cur);
    out.push({ p: cur, free });
    for (let j = i0 + 1; j <= i0 + n; j++) {
      const p = P[j], sal = salary(p);
      free += sal * (1 - c.save / 100);
      for (const f of annual) { const x = contribution(f, j, left[f.id] || 0); left[f.id] = (left[f.id] || 0) + x; free -= x; }
      for (const o of occs(p)) {
        if (isPaid(o)) continue;
        const cover = o.f?.freq === 'anual' ? Math.min(left[o.f.id] || 0, o.amount) : 0;
        if (cover) left[o.f.id] -= cover;
        free -= o.amount - cover;
      }
      free += sum(moves.filter(m => m.date >= p.start && m.date < p.end), sign);
      free -= day * diff(p.start, p.end) + cost(p) + routine(p);
      out.push({ p, free });
    }
    return out;
  }

  // Cómo queda la próxima quincena, con un desglose que siempre suma el resultado
  function nextPay() {
    const [a, b] = project(1), days = diff(b.p.start, b.p.end), sal = salary(b.p);
    const pays = sum(occs(b.p).filter(o => !isPaid(o)), o => o.amount), food = (daily?.value || 0) * days, trips = routine(b.p);
    return { p: b.p, free: b.free, days, carry: a.free, sal, pays, food, trips, other: b.free - (a.free + sal - pays - food - trips) };
  }

  // Cuotas de una compra: la primera en su fecha y las demás cada mes
  const installments = ({ amount, date, n = 1 }) => Array.from({ length: n }, (_, i) => {
    const d = D(date);
    return { date: i ? at(d.getFullYear(), d.getMonth() + i, d.getDate()) : date, amount: amount / n };
  });
  function afford(buy, day) {
    const opt = { daily: day ?? daily?.value ?? 0 }, base = project(3, opt);
    const run = b => {
      const extra = installments(b), after = project(3, { ...opt, extra }), low = Math.round(Math.min(...after.map(x => x.free)));
      return { extra, after, low, verdict: low < 0 ? 'no' : low < c.cushion ? 'justo' : 'si' };
    };
    const r = run(buy), end = base.at(-1).p.end;
    let next = null;
    if (r.verdict !== 'si') for (const x of base.slice(1)) if (x.p.start > buy.date && run({ ...buy, date: x.p.start }).verdict === 'si') { next = x.p.start; break; }
    return { ...r, base, next, wasNegative: Math.round(Math.min(...base.map(x => x.free))) < 0, beyond: r.extra.filter(x => x.date >= end).length };
  }

  // ---------- Límites por quincena ----------
  // Cuenta lo comprado en su fecha, aunque se deba; pagarlo después no vuelve a contar. ref: { cat } o { debt }
  const within = (date, p) => date >= p.start && date < p.end;
  const used = (ref, p, skip) => ref.debt
    ? sum(charges({ id: ref.debt }).filter(v => v.id !== skip && within(v.date, p)), v => toCrc(S.debts[ref.debt], v.amount))
    : sum(moves.filter(m => m.kind !== 'ingreso' && m.cat === ref.cat && !m.once && m.id !== skip && within(m.date, p)), m => m.amount)
      + sum(credit.filter(x => x.cat === ref.cat && x.id !== skip && within(x.date, p)), x => x.amount);
  const sameRef = (a, b) => (a.debt ? a.debt === b.debt : !b.debt && a.cat === b.cat);
  const limits = list('lims').filter(l => !l.debt || S.debts[l.debt]).map(l => {
    const n = used(l, cur);
    return { ...l, name: l.debt ? S.debts[l.debt].name : l.cat, used: n, left: l.amount - n };
  });
  // Cuánto quedaría del límite con una compra más, en la quincena de esa compra
  function limitAfter(ref, amount, date = hoy, skip) {
    const l = limits.find(x => sameRef(x, ref)), p = P.find(x => within(date, x));
    return l && p ? { name: l.name, left: l.amount - used(ref, p, skip) - amount } : null;
  }
  // Promedio de hasta 3 quincenas completas, para saber qué límite es realista
  function usual(ref) {
    const first = [...moves, ...list('fia')].map(m => m.date).sort()[0], full = P.slice(0, i0).filter(p => first && p.start >= first).slice(-3);
    return full.length ? sum(full, p => used(ref, p)) / full.length : null;
  }

  // ---------- Reparto de un ingreso extra que ya está en la cuenta ----------
  // Primero lo que falta en las próximas quincenas, después deudas sin fecha, después la mitad del resto a una meta
  function share(amount, day = daily?.value) {
    const ahead = project(3, { daily: day || 0 }), low = ahead.reduce((a, b) => (b.free < a.free ? b : a));
    let rest = day == null ? 0 : Math.max(0, Math.min(amount, Math.floor(low.free - c.cushion)));
    const keep = amount - rest;
    // Las deudas con fecha ya están restadas de las quincenas
    const loose = debts.filter(d => debtBal(d) > EPS && !plans.get(d.id).rows.length).map(d => ({ d, bal: toCrc(d, debtBal(d)) })).sort((a, b) => a.bal - b.bal)
      .map(x => { const put = Math.min(rest, x.bal); rest -= put; return { ...x, put }; });
    const open = goals.filter(g => !g.done).map(g => ({ g, left: g.price - goalSaved(g) })).filter(x => x.left > EPS).sort((a, b) => !!b.g.on - !!a.g.on || a.left - b.left)
      .map((x, i) => ({ ...x, put: i ? 0 : Math.min(x.left, Math.floor(rest / 2000) * 1000) }));
    return { keep, low, loose, goals: open, free: rest - sum(open, x => x.put) };
  }

  // ---------- Mes a mes: lo que entró, se gastó y se apartó ----------
  function months() {
    const map = new Map(), first = Object.keys(S.sal).sort()[0];
    const on = (date, k, n) => {
      if (date > hoy) return;
      const id = date.slice(0, 7), m = map.get(id) || { month: id, sal: 0, extra: 0, spend: 0, saved: 0, items: [] };
      m[k] += n; map.set(id, m);
      return m;
    };
    for (const p of P) if (first && p.nom >= first) { on(p.start, 'sal', salary(p)); on(p.start, 'saved', salary(p) * c.save / 100); }
    for (const m of moves) { const x = on(m.date, m.kind === 'ingreso' ? 'extra' : 'spend', m.amount); if (x && m.kind === 'ingreso') x.items.push(m); }
    for (const v of Object.values(S.paid)) on(v.date, v.meta ? 'saved' : 'spend', v.amount);
    for (const v of Object.values(S.dpay)) on(v.date, 'spend', v.amount);
    for (const v of Object.values(S.aho)) on(v.date, 'saved', v.amount);
    // Al comprar una meta, lo apartado antes paga la compra
    for (const g of goals) if (g.done) on(g.done, 'saved', -goalSaved(g));
    for (const m of map.values()) m.items.sort((a, b) => byDate(b, a));
    return [...map.values()].sort((a, b) => (a.month < b.month ? 1 : -1));
  }

  // ---------- Corregir saldo ----------
  function setBalance(amount, apart, now, salIn = true) {
    const k = fundTotal > apart && fundTotal > 0 ? apart / fundTotal : 1;
    return { date: hoy, at: now, amount, saved: Math.max(0, apart - fundTotal), funds: Object.fromEntries(Object.entries(funds).map(([id, v]) => [id, v * k])), salIn };
  }

  return {
    c, P, i0, cur, next: P[i0 + 1], salary, crc, toCrc, toDebt, occs, late, isPaid, val, payRec, now, cash, saved, funds, fundTotal,
    from: A.date, reviewDue: !!S.cfg.main && c.closed !== cur.nom, limits, limitAfter, usual, share,
    apart: saved + fundTotal, goals, goalSaved, goalTotal, goalRows, paydays, credit, owedToMe, months, daily, project, nextPay, afford, installments, setBalance, debts, debtBal, debtPays, ledger, plan, plans, inSpan, list,
    status: o => (isPaid(o) ? 'paid' : o.date < hoy && !o.g ? 'late' : ''),
  };
}

// ---------- Revisión de quincena ----------
// Devuelve los datos ya puestos al día, sin guardar nada. t: hora de la revisión
// amount: saldo real (null = está bien). paid: claves ya pagadas. owes: saldo real de cada fiado. spent: gastos que faltaron
export function review(S, hoy, { amount = null, salIn = true, paid = [], owes = {}, spent = [] }, t) {
  const s = structuredClone(S), e = engine(S, hoy), prev = add(e.cur.start, -1);
  let n = 0;
  const id = () => `r${t.toString(36)}${n++}`;
  // Recién pagado el salario, lo olvidado es de la quincena anterior
  const when = diff(e.cur.start, hoy) <= 4 && prev >= e.from ? prev : hoy;
  for (const o of e.now.occs) if (paid.includes(o.key) && !e.isPaid(o)) s.paid[o.key] = { ...e.payRec(o, t), date: o.date >= e.from && o.date <= hoy ? o.date : hoy };
  for (const d of e.debts) {
    if (owes[d.id] == null) continue;
    const more = owes[d.id] - e.debtBal(d);
    if (more > EPS) {
      const old = when >= d.created ? when : hoy, noon = D(prev).setHours(12);
      // En el propio día de pago, lo olvidado se paga con el salario de hoy y no con el siguiente
      s.fia[id()] = { debt: d.id, amount: more, date: old, note: 'Sin anotar', at: old === prev && e.cur.start === hoy && noon > (d.balAt || 0) ? noon : t };
    } else if (more < -EPS) s.dpay[id()] = { debt: d.id, name: d.name, amount: e.toCrc(d, -more), cap: -more, date: hoy, at: t };
  }
  for (const m of spent) s.moves[id()] = { kind: 'gasto', amount: m.amount, cat: m.cat, who: m.who || '', note: '', date: when, at: t };
  const x = engine(s, hoy), wait = salIn ? 0 : x.salary(x.cur), expected = x.cash - wait, gap = amount == null ? 0 : expected - amount;
  if (amount != null) {
    // Sin un saldo anterior confirmado, la diferencia es del arranque y no un gasto
    if (S.cfg.main?.bal && gap >= 1) s.moves[id()] = { kind: 'gasto', amount: gap, cat: 'Otros', note: 'Sin anotar', date: when, at: t };
    s.cfg.main = { ...s.cfg.main, bal: x.setBalance(amount, Math.max(0, Math.min(amount, x.apart - wait * x.c.save / 100)), t + 1, salIn) };
  }
  s.cfg.main = { ...s.cfg.main, closed: e.cur.nom };
  return { s, expected, gap, logged: !!S.cfg.main?.bal && gap >= 1, e: engine(s, hoy) };
}
