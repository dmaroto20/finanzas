import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, engine } from '../js/calc.js';
import { makeBackup, readBackup } from '../js/backup.js';

const full = () => {
  const S = emptyState();
  S.cfg.main = { d1: 15, d2: 28, rate: 500, save: 5, cushion: 10000, daily: '', bal: { date: '2026-12-24', at: 5, amount: 1000.55, saved: 0, funds: { x: 10 }, salIn: true }, closed: '2026-12-15' };
  S.sal['2026-12-15'] = { a: 100000.61, b: 90000 };
  S.fixed.x = { name: '<b>Luz</b>', amount: 9.99, cur: 'USD', freq: 'mensual', day: 31, created: '2026-12-15', from: '', to: '' };
  S.paid['x_2026-12'] = { amount: 4995, date: '2026-12-31', at: 9, due: '2026-12-31', name: 'Luz' };
  S.moves.m = { kind: 'gasto', amount: 500, date: '2026-12-24', cat: 'Comida', note: 'Café "ñ"', at: 6 };
  S.deps['2026-12-28'] = { date: '2026-12-26', at: 7 };
  S.debts.d = { name: 'Ana', kind: 'persona', orig: 5000, bal: 4000, balAt: 3, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'mensual', day: 1, created: '2026-12-20', from: '' };
  S.dpay.p = { debt: 'd', amount: 500, cap: 500, date: '2026-12-24', at: 8 };
  S.cats.k = { name: 'Café en grano', who: true, people: ['Ana', 'Luis'] };
  S.moves.w = { kind: 'gasto', amount: 9000, date: '2026-12-20', cat: 'Café en grano', who: 'Ana', note: '', at: 4 };
  S.debts.t = { name: 'Súper', kind: 'fiado', auto: true, orig: 0, bal: 0, balAt: 1, rate: 0, cuota: 0, ins: 0, cur: 'CRC', freq: 'quincenal', day: 1, created: '2026-12-20', from: '' };
  S.fixed.w = { name: 'Café, Ana', amount: 7000, cur: 'CRC', freq: 'unico', day: 1, month: 0, date: '2026-12-28', from: '', to: '', created: '2026-12-20', cat: 'Café', who: 'Ana', note: '', bought: '' };
  S.moves.inc = { kind: 'ingreso', cat: 'Ingreso extra', amount: 9000, note: 'Logo', date: '2027-01-05', at: 7, pending: true };
  S.metas.g = { name: 'Compu', price: 600000, each: 30000, created: '2026-12-20' };
  S.aho.h = { meta: 'g', amount: -500, date: '2026-12-22', at: 6 };
  S.paid['g_2026-12-1'] = { amount: 30000, date: '2026-12-20', at: 9, due: '2026-12-15', name: 'Compu', meta: 'g' };
  S.fia.c = { debt: 't', amount: 3500, date: '2026-12-21', note: 'Pan', at: 5 };
  S.fixed.s = { name: 'Bus', amount: 2500, cur: 'CRC', freq: 'semanal', days: [1, 4], cat: 'Transporte', day: 1, month: 0, created: '2026-12-20', from: '', to: '' };
  S.lims.a = { cat: 'Comida', amount: 40000 };
  S.lims.b = { debt: 't', amount: 25000 };
  return S;
};

test('exportar e importar devuelve exactamente lo mismo', () => {
  const S = full();
  assert.deepEqual(readBackup(makeBackup(S, '2026-12-24')).data, S);
});

test('rechaza archivos ajenos, cortados, nuevos o con datos malos', () => {
  const t = makeBackup(full(), '2026-12-24');
  const mut = f => { const o = JSON.parse(t); f(o); return JSON.stringify(o); };
  for (const bad of ['', 'hola', t.slice(0, 200), '{}', '[]', 'null',
    mut(o => (o.version = 99)), mut(o => (o.app = 'otra')), mut(o => (o.data.moves.m.amount = '500')), mut(o => (o.data.moves.m.amount = -1)), mut(o => (o.data.moves.w.who = 5)), mut(o => (o.data.cats.k.name = ' ')), mut(o => (o.data.fia.c.amount = -1)), mut(o => (o.data.metas.g.price = 0)), mut(o => (o.data.fixed.w.bought = 'ayer')), mut(o => (o.data.moves.inc.pending = 'no')), mut(o => delete o.data.debts.t.auto), mut(o => (o.data.lims.a.amount = 0)), mut(o => delete o.data.lims.a.cat), mut(o => (o.data.fixed.s.days = [])), mut(o => (o.data.fixed.s.days = [7])), mut(o => (o.data.cfg.main.closed = 'ayer')), mut(o => (o.data.cats.k.people = [1])),
    mut(o => (o.data.moves.m.date = '2026-02-31')), mut(o => (o.data.cfg.main.d1 = 30)), mut(o => (o.data.fixed = [])), mut(o => (o.data.fixed['a"b'] = o.data.fixed.x))])
    assert.throws(() => readBackup(bad), Error);
});

test('un respaldo anterior a los límites y la revisión sigue entrando', () => {
  const o = JSON.parse(makeBackup(full(), '2026-12-24'));
  delete o.data.lims; delete o.data.cfg.main.closed;
  const { data } = readBackup(JSON.stringify(o));
  assert.deepEqual(data.lims, {});
  assert.ok(engine(data, '2026-12-24').reviewDue);
});

test('versión 1 (datos de Claude): conserva los pagos ya marcados', () => {
  const f = (freq, o = {}) => ({ name: 'G', amount: 1000, cur: 'CRC', freq, day: 16, month: 11, date: '2026-12-20', created: '2026-12-15', from: '', to: '', ...o });
  const v1 = { app: 'mis-finanzas', version: 1, exportedAt: '2026-12-24', data: {
    cfg: { main: { d1: 15, d2: 28, rate: 500, save: 0 } }, sal: { '2026-12-15': { a: 100000, b: 100000 } },
    fixed: { m: f('mensual'), q: f('quincenal'), u: f('unico'), y: f('anual') },
    paid: Object.fromEntries(['m_2026-12-16', 'q_2026-12-15', 'u_2026-12-20', 'y_2026-12-16', 'q_2026-12-28'].map(k => [k, { amount: 1000, date: '2026-12-20' }])),
    moves: {}, deps: {} } };
  const { data, counts } = readBackup(JSON.stringify(v1));
  assert.deepEqual(data.cats, {});
  assert.equal(counts.fixed, 4);
  assert.deepEqual(Object.keys(data.paid).sort(), ['m_2026-12', 'q_2026-12-1', 'q_2026-12-2', 'u_u', 'y_2026']);
  const e = engine(data, '2026-12-24');
  assert.ok(e.now.occs.length === 4 && e.now.occs.every(e.isPaid));
});
