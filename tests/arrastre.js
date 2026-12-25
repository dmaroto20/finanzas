// Datos inventados compartidos y la prueba larga del arrastre, partida para correr en paralelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { add, emptyState, engine } from '../js/calc.js';

export const base = (o = {}) => {
  const S = emptyState();
  S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 0, ...o };
  S.sal['2026-12-15'] = { a: 400000, b: 400000 };
  return S;
};
export const fixed = (o = {}) => ({ name: 'Luz', amount: 50000, cur: 'CRC', freq: 'mensual', day: 20, created: '2026-12-15', from: '', to: '', ...o });
export const debt = (o = {}) => ({ name: 'Banco', kind: 'prestamo', orig: 3000000, bal: 3000000, balAt: 1, rate: 18, cuota: 100000, ins: 0, cur: 'CRC', freq: 'mensual', day: 5, created: '2026-12-20', from: '', ...o });
export const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} debía ser ${b}`);
export const pay = (S, e, o, at = 10) => { S.paid[o.key] = e.payRec(o, at); };

const TOTAL = 300, PARTS = 4;
export const arrastre = part => test(`arrastre: el cierre de una quincena es la apertura de la otra (${TOTAL} casos, parte ${part} de ${PARTS})`, () => {
  for (let t = part - 1; t < TOTAL; t += PARTS) {
    let seed = 7 + t * 7919; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
    rnd(9); rnd(9);
    const S = base({ save: rnd(3) * 5 });
    for (let i = 0; i < 4; i++) S.fixed['f' + i] = fixed({ amount: 1000 * (1 + rnd(60)), day: 1 + rnd(31), month: rnd(12), freq: ['mensual', 'quincenal', 'anual', 'unico'][rnd(4)], date: add('2026-12-15', rnd(120)), created: add('2026-12-15', rnd(20)) });
    if (rnd(2)) S.debts.d = debt({ bal: 100000 + rnd(900000), rate: rnd(30), cuota: 60000, freq: rnd(2) ? 'mensual' : 'quincenal', day: 1 + rnd(31) });
    let prev = null;
    for (let d = '2026-12-15'; d < '2027-04-20'; d = add(d, 1)) {
      let e = engine(S, d);
      if (prev && prev.start !== e.cur.start) near(e.now.carry, prev.free, 0.05);
      if (!rnd(4)) S.moves['m' + d] = { kind: rnd(5) ? 'gasto' : 'ingreso', amount: rnd(20000), date: d, at: 5 };
      for (const o of e.now.occs) if (!e.isPaid(o) && o.date <= d && !rnd(3)) {
        e = engine(S, d);
        const before = e.now.free; pay(S, e, o, t + 10);
        near(engine(S, d).now.free, before, 0.05); // pagar lo comprometido nunca cambia lo libre
      }
      e = engine(S, d);
      prev = { start: e.cur.start, free: e.now.free };
    }
  }
});
