import test from 'node:test';
import assert from 'node:assert/strict';
import { add, at, diff, emptyState, engine, fmtIn, hab, money, num, history, review } from '../js/calc.js';
import { base, debt, fixed, near, pay } from './arrastre.js';

test('historial: orden, personas, mes actual y cada cuánto', () => {
  const g = (date, amount, who, o = {}) => ({ kind: 'gasto', cat: 'Café', date, amount, who, at: 1, ...o });
  const h = history({ a: g('2026-11-20', 5000, 'Ana'), b: g('2026-12-10', 7000, 'Luis'), c: g('2026-12-20', 6000, 'Ana'), d: g('2026-12-20', 1000, 'Ana', { at: 2 }), e: g('2026-12-21', 9, 'X', { cat: 'Otra' }), f: g('2026-12-30', 800, 'Ana') }, 'Café', '2026-12-24');
  assert.deepEqual(h.list.map(m => m.id), ['f', 'd', 'c', 'b', 'a']);
  assert.deepEqual(h.people, [{ who: 'Ana', n: 3, total: 12000, last: '2026-12-20' }, { who: 'Luis', n: 1, total: 7000, last: '2026-12-10' }]);
  assert.equal(h.month, 14000);
  assert.equal(h.last, '2026-12-20');
  assert.equal(h.every, 15);
  assert.equal(history({}, 'Café', '2026-12-24').every, null);
});

test('días de pago: 15 y 28, viernes anterior si es fin de semana (2024-2040)', () => {
  for (let y = 2024; y <= 2040; y++) for (let m = 1; m <= 12; m++) for (const d of [15, 28]) {
    const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const want = new Date(Date.UTC(y, m - 1, d - (w === 6 ? 1 : w === 0 ? 2 : 0))).toISOString().slice(0, 10);
    assert.equal(hab(at(y, m - 1, d)), want);
  }
  assert.equal(hab('2027-02-28'), '2027-02-26');
});

test('cada día pertenece a un solo periodo', () => {
  for (let d = '2026-01-01'; d < '2029-01-01'; d = add(d, 1)) {
    const e = engine(emptyState(), d);
    assert.equal(e.P.filter(p => p.start <= d && d < p.end).length, 1, d);
  }
});

test('meses cortos y cambio de año', () => {
  assert.equal(at(2027, 1, 31), '2027-02-28');
  assert.equal(at(2028, 1, 31), '2028-02-29');
  assert.equal(at(2026, 12, 15), '2027-01-15');
  assert.deepEqual(engine(base(), '2026-12-24').project().map(x => x.p.start), ['2026-12-15', '2026-12-28', '2027-01-15', '2027-01-28']);
});

test('montos: miles, decimales e ida y vuelta sin perder céntimos', () => {
  assert.deepEqual(['5.000', '9,99', '1.234.567', '245.600,35', ''].map(num), [5000, 9.99, 1234567, 245600.35, 0]);
  for (const n of [0, 5, 9.99, 1000, 245600.35, 1234567.5]) assert.equal(num(fmtIn(n)), n);
  assert.equal(money(-1234567), '−₡1.234.567');
});

test('falla 1: pagar un atrasado no sube el dinero libre', () => {
  const S = base(); S.fixed.x = fixed();
  const e = engine(S, '2026-12-29');
  assert.equal(e.now.free, 750000);
  pay(S, e, e.late[0]);
  assert.equal(engine(S, '2026-12-29').now.free, 750000);
});

test('falla 2: un atraso viejo sigue apareciendo y restando', () => {
  const S = base(); S.fixed.x = fixed({ freq: 'unico', date: '2026-12-20' });
  const e = engine(S, '2027-03-20');
  assert.equal(e.late.length, 1);
  assert.equal(e.now.free, 7 * 400000 - 50000);
});

test('falla 3: lo pendiente de hoy no se resta otra vez en la próxima quincena', () => {
  const S = base(); S.fixed.x = fixed({ day: 26, amount: 25000 });
  assert.deepEqual(engine(S, '2026-12-24').project(3, { daily: 0 }).map(x => x.free), [375000, 775000, 1150000, 1550000]);
});

test('falla 4: un gasto nuevo no nace vencido', () => {
  const S = base(); S.fixed.x = fixed({ day: 16, created: '2026-12-24' });
  const e = engine(S, '2026-12-24');
  assert.equal(e.now.occs.length, 0);
  assert.equal(e.now.free, 400000);
});

test('falla 5: cambiar el día no borra que ya se pagó', () => {
  const S = base(); S.fixed.x = fixed({ day: 16 });
  const e = engine(S, '2026-12-24'); pay(S, e, e.now.occs[0]);
  S.fixed.x.day = 18;
  const e2 = engine(S, '2026-12-24');
  assert.equal(e2.status(e2.now.occs[0]), 'paid');
  assert.equal(e2.now.free, 350000);
});

test('arrastre: sobrante y faltante pasan a la siguiente quincena', () => {
  const S = base(); S.moves.a = { kind: 'gasto', amount: 500000, date: '2026-12-20' };
  assert.equal(engine(S, '2026-12-27').now.free, -100000);
  const e = engine(S, '2026-12-28');
  assert.equal(e.now.free, 300000);
  assert.equal(e.now.carry, -100000);
});

test('la proyección coincide con lo que después pasa de verdad', () => {
  const S = base({ save: 10 });
  S.fixed.a = fixed(); S.fixed.b = fixed({ freq: 'quincenal', amount: 30000 });
  S.fixed.c = fixed({ freq: 'anual', month: 1, day: 5, amount: 90000 });
  S.debts.d = debt();
  const guess = engine(S, '2026-12-24').project(3, { daily: 0 });
  for (const g of guess) near(engine(S, add(g.p.end, -1)).now.free, g.free, 0.05);
});

test('pago anual: se aparta completo y se paga de lo apartado', () => {
  const S = base(); S.fixed.x = fixed({ freq: 'anual', month: 5, day: 5, amount: 90000 });
  const due = '2027-06-05';
  near(engine(S, due).funds.x, 90000);
  const e = engine(S, due), free = e.now.free; pay(S, e, e.now.occs.find(o => o.date === due));
  near(engine(S, due).now.free, free);
  assert.equal(engine(S, due).funds.x, 0);
});

test('corregir saldo: lo anterior ya está incluido y lo nuevo sí cuenta', () => {
  const S = base(); S.fixed.x = fixed({ day: 26 });
  S.moves.a = { kind: 'gasto', amount: 1000, date: '2026-12-24', at: 50 };
  S.cfg.main.bal = engine(S, '2026-12-24').setBalance(200000, 20000, 100);
  assert.equal(engine(S, '2026-12-24').now.free, 200000 - 20000 - 50000);
  S.moves.b = { kind: 'gasto', amount: 5000, date: '2026-12-24', at: 150 };
  S.moves.c = { kind: 'gasto', amount: 9000, date: '2026-12-22', at: 160 };
  assert.equal(engine(S, '2026-12-24').now.free, 125000);
  assert.equal(engine(S, '2026-12-28').now.free, 525000);
});

test('corregir saldo en día de pago: salario incluido o no', () => {
  for (const [inc, want] of [[true, 100000], [false, 500000]]) {
    const S = base(); S.cfg.main.bal = engine(S, '2026-12-28').setBalance(100000, 0, 100, inc);
    assert.equal(engine(S, '2026-12-28').now.free, want);
  }
});

test('depósito adelantado abre el periodo y no duplica el salario', () => {
  const S = base(); S.deps['2026-12-28'] = { date: '2026-12-24', at: 5 };
  const e = engine(S, '2026-12-24');
  assert.equal(e.cur.start, '2026-12-24');
  assert.equal(e.now.free, 800000);
  assert.equal(engine(S, '2026-12-28').now.free, 800000);
});

test('deuda: cuotas e intereses contra la fórmula', () => {
  for (const [bal, rate, cuota] of [[3000000, 18, 100000], [8500000, 11.5, 185000], [500000, 36, 30000]]) {
    const S = base(); S.debts.d = debt({ bal, rate, cuota });
    const r = rate / 1200, n = -Math.log(1 - bal * r / cuota) / Math.log(1 + r), p = engine(S, '2026-12-24').plan({ ...S.debts.d, id: 'd' });
    assert.equal(p.count, Math.ceil(n));
    // Saldo antes de la última cuota, con la fórmula cerrada
    const k = p.count - 1, b = bal * (1 + r) ** k - cuota * ((1 + r) ** k - 1) / r;
    near(p.rows[k - 1].bal, b, 0.01);
    near(p.rows[k].pay, b * (1 + r), 0.01);
    near(p.total, bal + p.interest, 0.01);
  }
});

test('deuda: caso del plan, 41 cuotas; con 20.000 extra, 32', () => {
  const S = base(); S.debts.d = debt();
  const e = engine(S, '2026-12-24'), d = e.debts[0], a = e.plan(d), b = e.plan(d, { each: 20000 });
  assert.equal(a.count, 41); assert.equal(a.rows[0].date, '2027-01-05'); assert.equal(a.end, '2030-05-05');
  assert.equal(b.count, 32); assert.equal(b.end, '2029-08-05');
  assert.ok(b.interest < a.interest);
  const c = e.plan(d, { once: 500000, date: '2026-12-24' });
  assert.ok(c.count < a.count && c.interest < a.interest);
});

test('deuda: tasa cero, última cuota parcial, seguro, fin de mes y cuota insuficiente', () => {
  const S = base(), run = o => { S.debts.d = debt(o); const e = engine(S, '2026-12-24'); return e.plan(e.debts[0]); };
  const z = run({ bal: 250000, rate: 0, cuota: 100000 });
  assert.deepEqual(z.rows.map(r => r.pay), [100000, 100000, 50000]); assert.equal(z.interest, 0);
  assert.deepEqual(run({ bal: 200000, rate: 0, cuota: 100000 }).rows.length, 2);
  assert.deepEqual(run({ bal: 200000, rate: 0, cuota: 105000, ins: 5000 }).rows.map(r => r.pay), [105000, 105000]);
  assert.deepEqual(run({ bal: 300000, rate: 0, day: 31, from: '2027-01-01' }).rows.map(r => r.date), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.equal(run({ cuota: 45000 }).never, true);
  assert.equal(run({ cuota: 40000 }).end, null);
});

test('deuda a una persona: abono programado, quincenas y último pago parcial', () => {
  const S = base();
  S.debts.d = debt({ kind: 'persona', orig: 340000, bal: 340000, rate: 0, cuota: 30000, freq: 'quincenal', from: '2027-01-15' });
  S.fixed.x = fixed({ freq: 'unico', date: '2026-12-30', amount: 60000, debt: 'd' });
  let e = engine(S, '2026-12-30'), p = e.plans.get('d');
  assert.equal(p.count, 10); assert.equal(p.rows.at(-1).pay, 10000); assert.equal(p.end, '2027-05-28');
  pay(S, e, e.now.occs[0]);
  e = engine(S, '2026-12-30');
  assert.equal(e.debtBal(e.debts[0]), 280000); assert.equal(e.plans.get('d').end, '2027-05-28');
  const free = { ...debt({ kind: 'persona', bal: 50000, rate: 0, cuota: 0 }), id: 'z' };
  assert.equal(e.plan(free).end, null); assert.equal(e.plan(free).never, false);
});

test('deuda: pagar baja el saldo, no cambia la fecha final y deshacer lo restaura', () => {
  const S = base(); S.debts.d = debt();
  let e = engine(S, '2027-01-05'); const end = e.plans.get('d').end, o = e.now.occs[0];
  pay(S, e, o); e = engine(S, '2027-01-05');
  near(e.debtBal(e.debts[0]), 2945000); assert.equal(e.plans.get('d').end, end);
  assert.equal(e.now.occs.filter(x => x.id === 'd').length, 1);
  delete S.paid[o.key]; e = engine(S, '2027-01-05');
  assert.equal(e.debtBal(e.debts[0]), 3000000);
});

test('deuda en dólares: la cuota se resta en colones y el saldo queda en dólares', () => {
  const S = base(); S.debts.d = debt({ cur: 'USD', bal: 1000, orig: 1000, rate: 12, cuota: 100 });
  let e = engine(S, '2027-01-05'); assert.equal(e.now.occs[0].amount, 50000);
  pay(S, e, e.now.occs[0]); e = engine(S, '2027-01-05');
  near(e.debtBal(e.debts[0]), 910);
});

test('¿me alcanza?: contado, cuotas, colchón y cuándo sí', () => {
  const S = base({ cushion: 50000 }), e = engine(S, '2026-12-24'), go = (amount, n = 1) => e.afford({ amount, date: '2026-12-24', n }, 0);
  assert.deepEqual(go(100000).after.map(x => x.free), [300000, 700000, 1100000, 1500000]);
  assert.equal(go(350000).verdict, 'si'); assert.equal(go(350001).verdict, 'justo'); assert.equal(go(400001).verdict, 'no');
  assert.equal(go(700000).next, '2026-12-28');
  const q = go(600000, 6);
  assert.deepEqual(q.extra.map(x => x.date), ['2026-12-24', '2027-01-24', '2027-02-24', '2027-03-24', '2027-04-24', '2027-05-24']);
  assert.deepEqual(q.after.map(x => x.free), [300000, 700000, 1000000, 1400000]);
  assert.equal(q.beyond, 4);
});

test('¿me alcanza?: el gasto diario cuenta por día', () => {
  const e = engine(base(), '2026-12-24');
  assert.deepEqual(e.project(1, { daily: 1000 }).map(x => x.free), [396000, 796000 - 1000 * diff('2026-12-28', '2027-01-15')]);
});

test('gasto diario automático: solo quincenas completas y sin compras puntuales', () => {
  const S = base(); S.moves.a = { kind: 'gasto', amount: 300000, date: '2026-12-24' };
  assert.equal(engine(S, '2026-12-29').daily, null);
  S.moves.b = { kind: 'gasto', amount: 31000, date: '2027-01-02' };
  S.moves.c = { kind: 'gasto', amount: 99000, date: '2027-01-20', once: true };
  const d = engine(S, '2027-01-30').daily;
  assert.equal(d.auto, true); near(d.value, 31000 / 31);
});

test('fiado: apuntar no baja el dinero, pagar sí, y el historial suma por mes', () => {
  const base = () => {
    const S = emptyState();
    S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0 };
    S.sal['2026-12-15'] = { a: 100000, b: 100000 };
    S.debts.t = { name: 'Súper', kind: 'fiado', auto: true, orig: 0, bal: 0, balAt: 1, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-15', from: '' };
    return S;
  };
  const buy = (S, id, date, amount, at) => (S.fia[id] = { debt: 't', date, amount, at, note: '' });
  let S = base(), e = engine(S, '2026-12-24');
  const free = e.now.free;
  assert.equal(e.occs(e.next).length, 0);
  buy(S, 'a', '2026-12-18', 4000, 10); buy(S, 'b', '2026-12-24', 6000, 11);
  e = engine(S, '2026-12-24');
  const d = e.debts[0];
  assert.equal(e.debtBal(d), 10000);
  assert.equal(e.now.free, free);
  assert.deepEqual(e.occs(e.next).map(o => [o.date, o.amount]), [['2026-12-28', 10000]]);
  assert.equal(e.project(1)[1].free, free + 90000);
  // Pago parcial y después completo desde Pagos
  S.dpay.p = { debt: 't', amount: 3000, cap: 3000, date: '2026-12-24', at: 12 };
  e = engine(S, '2026-12-24');
  assert.equal(e.now.free, free - 3000);
  assert.equal(e.occs(e.next)[0].amount, 7000);
  e = engine(S, '2026-12-28');
  const o = e.now.occs[0];
  S.paid[o.key] = e.payRec(o, 20);
  e = engine(S, '2026-12-28');
  assert.equal(e.debtBal(e.debts[0]), 0);
  // Lo nuevo se paga con el siguiente salario, no aparece vencido
  buy(S, 'c', '2027-02-02', 2500, 30);
  e = engine(S, '2027-02-03');
  assert.equal(e.late.length, 0);
  assert.deepEqual(e.occs(e.next).map(x => [x.date, x.amount]), [['2027-02-15', 2500]]);
  assert.deepEqual(e.ledger(e.debts[0]).map(m => [m.month, m.charged, m.paid]), [['2027-02', 2500, 0], ['2026-12', 10000, 10000]]);
  // Si pasa la fecha sin pagar, sí queda vencido
  e = engine(S, '2027-02-27');
  assert.equal(e.late[0]?.amount ?? e.now.occs[0].amount, 2500);
  // "Cuando pueda" no pone fecha
  S.debts.t.auto = false;
  e = engine(S, '2027-02-03');
  assert.equal(e.occs(e.next).length, 0);
  assert.equal(e.debtBal(e.debts[0]), 2500);
});

test('fiado: comprar el mismo día de pago pasa al siguiente, aun con fin de semana', () => {
  const S = emptyState();
  S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0 };
  S.sal['2026-12-15'] = { a: 100000, b: 100000 };
  S.debts.t = { name: 'Súper', kind: 'fiado', auto: true, orig: 0, bal: 0, balAt: 1, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-15', from: '' };
  // El 28 de febrero de 2027 es domingo: se paga el viernes 26
  for (const day of ['2027-02-26', '2027-02-27']) {
    S.fia = { a: { debt: 't', date: day, amount: 1000, at: 5 } };
    const e = engine(S, day);
    assert.equal(e.late.length, 0);
    assert.equal(e.plans.get('t').rows[0].date, '2027-03-15');
  }
});

test('fiado: anotar hoy una compra vieja no la deja vencida', () => {
  const S = emptyState();
  S.sal['2026-12-15'] = { a: 100000, b: 100000 };
  S.debts.t = { name: 'Súper', kind: 'fiado', auto: true, orig: 0, bal: 0, balAt: 1, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-15', from: '' };
  S.fia.a = { debt: 't', date: '2026-11-20', amount: 1000, at: new Date(2026, 11, 24, 10).getTime() };
  const e = engine(S, '2026-12-24');
  assert.equal(e.late.length, 0);
  assert.equal(e.plans.get('t').rows[0].date, '2026-12-28');
});

test('metas: apartar baja lo libre pero no el saldo; comprar libera lo apartado', () => {
  const mk = () => {
    const S = emptyState();
    S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0 };
    S.sal['2026-12-15'] = { a: 100000, b: 100000 };
    S.metas.g = { name: 'Compu', price: 70000, each: 30000, created: '2026-12-24', on: true };
    return S;
  };
  const S = mk();
  let e = engine(S, '2026-12-24');
  assert.equal(e.now.free, 100000);
  assert.deepEqual(e.goalRows.get('g').map(r => [r.date, r.amount]), [['2026-12-28', 30000], ['2027-01-15', 30000], ['2027-01-28', 10000]]);
  assert.deepEqual(e.project(3).map(r => r.free), [100000, 170000, 240000, 330000]);
  assert.equal(e.paydays('2026-12-28', '2027-01-28'), 3);
  // Apartar hoy a mano
  S.aho.a = { meta: 'g', amount: 5000, date: '2026-12-24', at: 5 };
  e = engine(S, '2026-12-24');
  assert.equal(e.now.free, 95000);
  assert.equal(e.cash, 100000);
  assert.equal(Math.round(e.now.carry), 0);
  // En el salario siguiente: pendiente y marcado dejan lo mismo libre
  e = engine(S, '2026-12-29');
  const o = e.now.occs.find(x => x.g), free = e.now.free;
  assert.equal(free, 165000);
  assert.equal(e.status(o), '');
  S.paid[o.key] = e.payRec(o, 20);
  e = engine(S, '2026-12-29');
  assert.equal(e.now.free, free);
  assert.equal(e.cash, 200000);
  assert.equal(e.goalSaved(e.goals[0]), 35000);
  // Corregir el saldo no borra lo apartado
  const T = structuredClone(S);
  T.cfg.main.bal = e.setBalance(150000, 0, 30);
  assert.equal(engine(T, '2026-12-29').now.free, 115000);
  // No apartar en una quincena no la deja vencida ni inventa ahorro
  const U = mk();
  e = engine(U, '2027-01-20');
  assert.equal(e.late.length, 0);
  assert.equal(e.goalSaved(e.goals[0]), 0);
  // Comprada: sale el precio y lo demás queda libre
  S.metas.g.done = '2026-12-29';
  S.moves.m = { kind: 'gasto', amount: 70000, cat: 'Otros', note: 'Compu', date: '2026-12-29', at: 40, once: true };
  e = engine(S, '2026-12-29');
  assert.equal(e.now.free, 130000);
  assert.equal(e.goalTotal, 0);
  assert.equal(e.goalRows.get('g').length, 0);
});

test('metas: cientos de casos, el plan suma justo lo que falta y sigue los salarios', () => {
  for (let i = 1; i <= 200; i++) {
    const S = emptyState(), price = 1000 * i + 7, each = 500 + (i * 137) % 40000, hoy = add('2026-01-01', i * 3);
    S.sal['2025-12-15'] = { a: 1, b: 1 };
    S.metas.g = { name: 'x', price, each, created: hoy };
    const e = engine(S, hoy), r = e.goalRows.get('g');
    assert.ok(Math.abs(r.reduce((t, x) => t + x.amount, 0) - price) < 0.01, hoy);
    assert.equal(r.length, Math.ceil(price / each));
    assert.ok(r.every((x, j) => x.date >= hoy && (!j || x.date > r[j - 1].date)));
    assert.equal(new Set(r.map(x => x.key)).size, r.length);
  }
});

test('compra que se debe: está en el historial y resta una sola vez', () => {
  const S = emptyState();
  S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0 };
  S.sal['2026-12-15'] = { a: 100000, b: 100000 };
  const w = { name: 'Café, Ana', cur: 'CRC', freq: 'unico', day: 1, from: '', to: '', created: '2026-12-20', cat: 'Café', who: 'Ana' };
  S.fixed.w = { ...w, amount: 7000, date: '2026-12-28', bought: '2026-12-20' };
  S.fixed.x = { ...w, amount: 3000, date: '2026-12-30', bought: '' };
  S.moves.m = { kind: 'gasto', amount: 1000, cat: 'Café', who: 'Ana', date: '2026-12-10', at: 1 };
  let e = engine(S, '2026-12-24'), h = history(S.moves, 'Café', '2026-12-24', e.credit);
  assert.equal(h.owed, 10000);
  assert.deepEqual(h.people, [{ who: 'Ana', n: 3, total: 11000, last: '2026-12-20', owed: 10000 }]);
  assert.equal(h.month, 8000);
  assert.equal(h.last, '2026-12-20');
  assert.equal(h.every, 10);
  assert.equal(h.list.at(-1).date, '');
  e = engine(S, '2026-12-28');
  const before = e.now.free, cash = e.cash, o = e.now.occs.find(x => x.id === 'w');
  S.paid[o.key] = e.payRec(o, 9);
  e = engine(S, '2026-12-28');
  assert.equal(e.now.free, before);
  assert.equal(e.cash, cash - 7000);
  h = history(S.moves, 'Café', '2026-12-28', e.credit);
  assert.equal(h.owed, 3000);
  assert.equal(h.list.length, 3);
});

test('ingreso extra: lo que deben no cuenta hasta cobrarlo, y cada mes cuadra', () => {
  const S = emptyState();
  S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0 };
  S.sal['2026-12-15'] = { a: 100000, b: 120000 };
  let e = engine(S, '2026-12-24');
  const free = e.now.free, ahead = e.project(3).map(r => r.free);
  S.moves.i = { kind: 'ingreso', cat: 'Ingreso extra', amount: 50000, date: '2026-12-26', at: 1, pending: true };
  e = engine(S, '2026-12-24');
  assert.equal(e.now.free, free);
  assert.deepEqual(e.project(3).map(r => r.free), ahead);
  assert.equal(e.owedToMe.length, 1);
  S.moves.i = { ...S.moves.i, pending: undefined, date: '2026-12-24' };
  S.metas.g = { name: 'Compu', price: 20000, each: 0, created: '2026-12-24' };
  S.aho.a = { meta: 'g', amount: 20000, date: '2026-12-24', at: 2 };
  S.moves.g = { kind: 'gasto', cat: 'Comida', amount: 8000, date: '2026-12-24', at: 3 };
  e = engine(S, '2026-12-24');
  assert.equal(e.now.free, free + 50000 - 20000 - 8000);
  S.metas.g.done = '2027-01-10';
  S.moves.c = { kind: 'gasto', cat: 'Otros', amount: 20000, date: '2027-01-10', at: 4, once: true };
  e = engine(S, '2027-01-12');
  const m = e.months();
  assert.deepEqual(m.map(({ items, ...x }) => x), [
    { month: '2027-01', sal: 0, extra: 0, spend: 20000, saved: -20000 },
    { month: '2026-12', sal: 220000, extra: 50000, spend: 8000, saved: 20000 },
  ]);
  // Sumados, los meses dan el dinero que hay en la cuenta
  assert.equal(m.reduce((t, x) => t + x.sal + x.extra - x.spend, 0), e.cash);
});

test('meta simulada: muestra el plan sin tocar pagos ni quincenas', () => {
  const S = emptyState();
  S.sal['2026-12-15'] = { a: 100000, b: 100000 };
  const base = engine(S, '2026-12-24'), free = base.project(3).map(r => r.free);
  S.metas.g = { name: 'Compu', price: 70000, each: 30000, created: '2026-12-24' };
  let e = engine(S, '2026-12-24');
  assert.equal(e.goalRows.get('g').length, 3);
  assert.equal(e.occs(e.next).length, 0);
  assert.deepEqual(e.project(3).map(r => r.free), free);
  assert.deepEqual(e.months(), base.months());
  S.metas.g.on = true;
  e = engine(S, '2026-12-24');
  assert.equal(e.occs(e.next).length, 1);
  assert.equal(e.project(1)[1].free, free[1] - 30000);
});

test('próximo salario: el desglose suma el resultado en 300 fechas', () => {
  for (let i = 0; i < 300; i++) {
    const S = emptyState(), hoy = add('2026-12-16', i);
    S.cfg.main = { d1: 15, d2: 28, rate: 500, save: i % 3 ? 0 : 10, daily: i % 2 ? 3000 : '' };
    S.sal['2026-12-15'] = { a: 317000, b: 293000 };
    S.fixed.a = { name: 'Casa', amount: 30000, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-16' };
    S.fixed.b = { name: 'Marchamo', amount: 120000, cur: 'CRC', freq: 'anual', day: 20, month: 11, created: '2026-12-16' };
    const e = engine(S, hoy), n = e.nextPay();
    assert.ok(Math.abs(n.free - (n.carry + n.sal - n.pays - n.food + n.other)) < 0.01, hoy);
    assert.equal(n.free, e.project(1)[1].free);
    assert.ok(n.p.start > hoy && n.days > 10);
    // Al llegar la fecha, la quincena empieza sola
    assert.equal(engine(S, n.p.start).cur.start, n.p.start);
  }
});

// ---------- Revisión, límites y reparto ----------
const tab = (o = {}) => ({ name: 'Súper', kind: 'fiado', auto: true, orig: 0, bal: 0, balAt: 1, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-15', from: '', ...o });
const T = Date.parse('2026-12-28T15:00:00');

test('revisión: aparece sola en cada quincena y guardarla la apaga', () => {
  const S = base();
  assert.ok(engine(S, '2026-12-24').reviewDue);
  const { s } = review(S, '2026-12-24', {}, T);
  assert.equal(engine(s, '2026-12-27').reviewDue, false);
  assert.equal(engine(s, '2026-12-28').reviewDue, true);
  assert.equal(engine(emptyState(), '2026-12-24').reviewDue, false);
  // Sin responder nada, no cambia ningún monto
  assert.equal(engine(s, '2026-12-24').now.free, engine(S, '2026-12-24').now.free);
});

test('revisión: el saldo real manda y lo que falta queda como gasto una sola vez', () => {
  const S = base({ bal: { date: '2026-12-20', at: 5, amount: 200000, saved: 0, funds: {}, salIn: true } });
  S.fixed.x = fixed({ day: 27 });
  const key = 'x_2026-12', r = review(S, '2026-12-28', { amount: 520000, paid: [key], spent: [{ amount: 10000, cat: 'Comida' }] }, T);
  assert.equal(r.expected, 540000);
  assert.equal(r.gap, 20000);
  assert.equal(r.e.cash, 520000);
  assert.equal(r.e.now.free, 520000);
  assert.equal(r.e.now.into, 400000); // corregir el saldo no borra el resumen
  assert.equal(r.s.paid[key].date, '2026-12-27');
  const m = Object.values(r.s.moves);
  assert.deepEqual(m.map(x => [x.amount, x.cat, x.note, x.date]), [[10000, 'Comida', '', '2026-12-27'], [20000, 'Otros', 'Sin anotar', '2026-12-27']]);
  assert.equal(S.cfg.main.bal.amount, 200000); // no toca los datos originales
});

test('revisión: la primera vez corrige el saldo sin inventar un gasto', () => {
  const r = review(base(), '2026-12-24', { amount: 90000 }, T);
  assert.equal(r.gap, 310000);
  assert.equal(r.e.cash, 90000);
  assert.deepEqual(r.s.moves, {});
});

test('revisión: si el salario de hoy no ha entrado, no se cuenta dos veces', () => {
  const S = base({ save: 10, bal: { date: '2026-12-20', at: 5, amount: 100000, saved: 0, funds: {}, salIn: true } });
  const r = review(S, '2026-12-28', { amount: 100000, salIn: false }, T);
  assert.equal(r.gap, 0);
  assert.equal(r.e.cash, 500000);
  assert.equal(r.e.saved, 40000);
});

test('revisión: fiado de más queda como compra y se paga con el salario de hoy; de menos, como pago', () => {
  const S = base(); S.debts.t = tab();
  let r = review(S, '2026-12-28', { owes: { t: 30000 } }, T);
  assert.equal(r.e.debtBal(r.e.debts[0]), 30000);
  assert.deepEqual(r.e.now.occs.map(o => [o.date, o.amount]), [['2026-12-28', 30000]]);
  assert.equal(r.e.late.length, 0);
  r = review(S, '2026-12-24', { owes: { t: 30000 } }, T - 4 * 864e5);
  assert.equal(r.e.now.occs.length, 0);
  assert.equal(r.e.occs(r.e.next)[0].amount, 30000);
  S.debts.t.bal = 50000;
  const before = engine(S, '2026-12-24').cash;
  r = review(S, '2026-12-24', { owes: { t: 20000 } }, T);
  assert.equal(r.e.debtBal(r.e.debts[0]), 20000);
  assert.equal(r.e.cash, before - 30000);
  // Con saldo real, el pago olvidado ya está incluido
  r = review(S, '2026-12-24', { amount: before - 30000, owes: { t: 20000 } }, T);
  assert.equal(r.gap, 0);
  assert.equal(r.e.cash, before - 30000);
});

test('revisión: cada mes sigue cuadrando con el dinero de la cuenta', () => {
  const S = base(); S.debts.t = tab({ bal: 40000 }); S.fixed.x = fixed();
  let s = S;
  const total = x => x.months().reduce((t, m) => t + m.sal + m.extra - m.spend, 0);
  s = review(s, '2026-12-24', { amount: 400000 }, T).s;
  s = review(s, '2026-12-28', { amount: 610000, paid: ['x_2026-12'], owes: { t: 15000 }, spent: [{ amount: 7000, cat: 'Comida' }] }, T + 9).s;
  const e = engine(s, '2026-12-28');
  assert.equal(e.cash, 610000);
  assert.equal(total(e), e.cash);
});

test('límites: cuentan lo fiado por su fecha de compra y pagar no vuelve a contar', () => {
  const S = base(), H = '2026-12-24';
  S.lims.a = { cat: 'Café', amount: 50000 }; S.lims.b = { debt: 't', amount: 20000 }; S.lims.z = { debt: 'borrada', amount: 1 };
  S.debts.t = tab();
  S.moves.a = { kind: 'gasto', cat: 'Café', amount: 10000, date: '2026-12-16', at: 1 };
  S.moves.old = { kind: 'gasto', cat: 'Café', amount: 99, date: '2026-12-14', at: 1 };
  S.moves.big = { kind: 'gasto', cat: 'Café', amount: 5000, date: '2026-12-17', at: 1, once: true };
  S.fixed.c = fixed({ freq: 'unico', date: '2026-12-28', amount: 30000, cat: 'Café', who: 'Ana', bought: '2026-12-20' });
  S.fia.f = { debt: 't', amount: 15000, date: '2026-12-22', at: 5 };
  let e = engine(S, H);
  assert.deepEqual(e.limits.map(l => [l.name, l.used, l.left]), [['Café', 40000, 10000], ['Súper', 15000, 5000]]);
  assert.equal(e.limitAfter({ cat: 'Café' }, 12000).left, -2000);
  assert.equal(e.limitAfter({ cat: 'Café' }, 12000, H, 'a').left, 8000);
  assert.equal(e.limitAfter({ cat: 'Café' }, 12000, '2026-12-14').left, 37901);
  assert.equal(e.limitAfter({ debt: 't' }, 1000).left, 4000);
  assert.equal(e.limitAfter({ cat: 'Comida' }, 1), null);
  S.paid.c_u = { amount: 30000, date: '2026-12-28', at: 9, due: '2026-12-28', name: 'Café' };
  e = engine(S, '2026-12-28');
  assert.deepEqual(e.limits.map(l => l.used), [0, 0]); // quincena nueva, límite nuevo
  assert.equal(engine(base(), H).usual({ cat: 'Café' }), null);
});

test('reparto: cubre lo que falta, después deudas sin fecha y después la meta', () => {
  const S = base({ daily: 0, cushion: 20000 }), H = '2026-12-24';
  S.fixed.x = fixed({ freq: 'unico', date: '2026-12-26', amount: 430000 });
  S.debts.p = debt({ kind: 'persona', name: 'Ana', rate: 0, cuota: 0, orig: 10000, bal: 10000 });
  S.metas.g = { name: 'Compu', price: 600000, each: 0, created: H };
  S.moves.i = { kind: 'ingreso', amount: 100000, date: H, at: 5 };
  let r = engine(S, H).share(100000);
  assert.deepEqual([r.keep, r.loose[0].put, r.goals[0].put, r.free], [50000, 10000, 20000, 20000]);
  // Sin gasto diario no recomienda montos
  S.cfg.main.daily = '';
  r = engine(S, H).share(100000);
  assert.deepEqual([r.keep, r.loose[0].put, r.goals[0].put, r.free], [100000, 0, 0, 0]);
  assert.equal(engine(S, H).share(100000, 0).keep, 50000);
});

test('reparto: en cientos de casos siempre suma el ingreso y no deja quincenas cortas', () => {
  for (let i = 0; i < 300; i++) {
    const S = base({ daily: (i % 7) * 2000, cushion: (i % 3) * 10000 }), H = add('2026-12-16', i % 90), amount = 1000 + i * 733;
    S.fixed.x = fixed({ freq: 'quincenal', amount: 250000 + (i % 11) * 20000 });
    S.debts.p = debt({ kind: 'persona', rate: 0, cuota: 0, orig: 90000, bal: (i % 5) * 15000 });
    S.metas.g = { name: 'Compu', price: 5000 + i * 1000, each: 0, created: '2026-12-15' };
    S.moves.i = { kind: 'ingreso', amount, date: H, at: 5 };
    const r = engine(S, H).share(amount), parts = [r.keep, r.free, ...r.loose.map(x => x.put), ...r.goals.map(x => x.put)];
    assert.ok(parts.every(x => x >= 0), String(parts));
    near(parts.reduce((a, b) => a + b, 0), amount);
    for (const x of r.loose) if (x.put) S.dpay['d' + x.d.id] = { debt: x.d.id, amount: x.put, cap: x.put, date: H, at: 6 };
    for (const x of r.goals) if (x.put) S.aho['a' + x.g.id] = { meta: x.g.id, amount: x.put, date: H, at: 6 };
    if (r.keep < amount) assert.ok(Math.min(...engine(S, H).project(3).map(x => x.free)) >= S.cfg.main.cushion - 0.01);
  }
});

test('gasto por día de la semana: aparta lo que falta y libera lo que no se gastó', () => {
  const S = base();
  S.fixed.b = fixed({ name: 'Bus', amount: 2500, freq: 'semanal', days: [1, 4], cat: 'Transporte' });
  const free = d => engine(S, d).now.free, spend = (date, amount, cat = 'Transporte') => (S.moves[date + cat] = { kind: 'gasto', cat, amount, date, at: 5 });
  // Del jueves 24 al domingo 27 solo queda el jueves; no aparece como pago ni queda vencido
  assert.equal(free('2026-12-24'), 397500);
  assert.equal(engine(S, '2026-12-24').now.occs.length, 0);
  spend('2026-12-24', 1000, 'Comida');
  assert.equal(free('2026-12-24'), 396500);
  spend('2026-12-24', 1000); // gastó menos: el resto sigue apartado solo hasta que termine el día
  assert.equal(free('2026-12-24'), 396500);
  assert.equal(free('2026-12-25'), 398000);
  spend('2026-12-24', 4000); // gastó más: cuenta lo real, no los dos
  assert.equal(free('2026-12-24'), 395000);
  delete S.moves['2026-12-24Transporte'];
  assert.equal(free('2026-12-25'), 399000); // no fue: queda libre solo
  // Del 28 de diciembre al 14 de enero hay 3 lunes y 3 jueves
  const e = engine(S, '2026-12-25'), n = e.nextPay();
  assert.equal(n.trips, 15000);
  assert.equal(n.free, 399000 + 400000 - 15000);
  assert.ok(Math.abs(n.other) < 0.01);
  assert.equal(engine(S, '2026-12-28').now.carry, 399000);
  // Con fecha final, después ya no cuenta
  S.fixed.b.to = '2026-12-31';
  assert.equal(engine(S, '2026-12-25').nextPay().trips, 5000);
});

test('gasto por día de la semana: no se repite en el gasto diario promedio', () => {
  const S = base();
  for (let d = '2026-12-16'; d < '2027-02-01'; d = add(d, 1)) { S.moves['c' + d] = { kind: 'gasto', cat: 'Comida', amount: 1000, date: d, at: 5 }; S.moves['t' + d] = { kind: 'gasto', cat: 'Transporte', amount: 700, date: d, at: 5 }; }
  near(engine(S, '2027-02-01').daily.value, 1700);
  S.fixed.b = fixed({ freq: 'semanal', days: [1, 4], cat: 'Transporte' });
  near(engine(S, '2027-02-01').daily.value, 1000);
});
