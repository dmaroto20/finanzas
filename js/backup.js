// Respaldo: crea el archivo y valida todo antes de aceptar uno.
import { COLS, D, emptyState, iso } from './calc.js';

export const VERSION = 2;
export const makeBackup = (S, when) => JSON.stringify({ app: 'mis-finanzas', version: VERSION, exportedAt: when, data: S }, null, 1);

const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(D(s)) === s;
const optDate = s => s == null || s === '' || isDate(s);
const isNum = n => typeof n === 'number' && Number.isFinite(n);
const pos = n => isNum(n) && n >= 0;
const optPos = n => n == null || n === '' || pos(n);
const day = n => Number.isInteger(n) && n >= 1 && n <= 31;
const text = s => typeof s === 'string' && s.length <= 200;
const optText = s => s == null || text(s);
const cur = s => s === 'CRC' || s === 'USD';
const obj = o => !!o && typeof o === 'object' && !Array.isArray(o);

const okBal = b => b == null || (obj(b) && isDate(b.date) && isNum(b.at) && isNum(b.amount) && pos(b.saved) && obj(b.funds) && Object.values(b.funds).every(pos));
const RULES = {
  cfg: (v, id) => id === 'main' && day(v.d1) && day(v.d2) && v.d1 < v.d2 && isNum(v.rate) && v.rate > 0 && pos(v.save) && v.save <= 100 && optPos(v.cushion) && optPos(v.daily) && okBal(v.bal) && optDate(v.closed),
  sal: (v, id) => isDate(id) && pos(v.a) && pos(v.b),
  fixed: v => text(v.name) && pos(v.amount) && cur(v.cur) && isDate(v.created) && optDate(v.from) && optDate(v.to) && optText(v.debt) && optText(v.cat) && optText(v.who) && optText(v.note) && optDate(v.bought)
    && (v.freq === 'unico' ? isDate(v.date) : v.freq === 'quincenal' || (v.freq === 'semanal' && Array.isArray(v.days) && v.days.length > 0 && v.days.every(n => Number.isInteger(n) && n >= 0 && n <= 6) && !!v.cat) || (v.freq === 'mensual' && day(v.day)) || (v.freq === 'anual' && day(v.day) && Number.isInteger(v.month) && v.month >= 0 && v.month <= 11)),
  paid: v => pos(v.amount) && isDate(v.date) && optDate(v.due) && optText(v.debt) && optText(v.meta) && optText(v.name) && (v.cap == null || isNum(v.cap)),
  moves: v => (v.kind === 'gasto' || v.kind === 'ingreso') && pos(v.amount) && isDate(v.date) && optText(v.note) && optText(v.cat) && optText(v.who) && (v.pending == null || typeof v.pending === 'boolean'),
  deps: (v, id) => isDate(id) && isDate(v.date),
  debts: v => text(v.name) && (v.kind === 'prestamo' || v.kind === 'persona' || (v.kind === 'fiado' && typeof v.auto === 'boolean')) && pos(v.orig) && pos(v.bal) && pos(v.rate) && pos(v.cuota) && pos(v.ins) && cur(v.cur)
    && (v.freq === 'quincenal' || (v.freq === 'mensual' && day(v.day))) && isDate(v.created) && optDate(v.from),
  dpay: v => text(v.debt) && pos(v.amount) && pos(v.cap) && isDate(v.date),
  fia: v => text(v.debt) && pos(v.amount) && isDate(v.date) && optText(v.note),
  metas: v => text(v.name) && pos(v.price) && v.price > 0 && pos(v.each) && isDate(v.created) && optDate(v.done) && (v.on == null || typeof v.on === 'boolean'),
  aho: v => text(v.meta) && isNum(v.amount) && isDate(v.date),
  lims: v => pos(v.amount) && v.amount > 0 && (v.debt == null ? text(v.cat) && !!v.cat : text(v.debt) && v.cat == null),
  cats: v => text(v.name) && !!v.name.trim() && typeof v.who === 'boolean' && (v.people == null || (Array.isArray(v.people) && v.people.every(text))),
};
const NAMES = { cfg: 'ajustes', sal: 'salarios', fixed: 'gastos fijos', paid: 'pagos', moves: 'movimientos', deps: 'depósitos', debts: 'deudas', dpay: 'abonos', cats: 'categorías', fia: 'compras fiadas', metas: 'metas', aho: 'ahorros', lims: 'límites' };

// La versión 1 marcaba los pagos con la fecha exacta; ahora se usa el mes
function upgradePaid(data) {
  const c = data.cfg.main || { d1: 15, d2: 28 }, out = {};
  for (const [k, v] of Object.entries(data.paid)) {
    const i = k.lastIndexOf('_'), id = k.slice(0, i), date = k.slice(i + 1), f = data.fixed[id];
    if (!isDate(date)) { out[k] = v; continue; }
    const suffix = !f ? date : f.freq === 'unico' ? 'u' : f.freq === 'anual' ? date.slice(0, 4)
      : f.freq === 'quincenal' ? `${date.slice(0, 7)}-${D(date).getDate() > c.d1 ? 2 : 1}` : date.slice(0, 7);
    out[`${id}_${suffix}`] = { due: date, name: f?.name || 'Eliminado', ...v };
  }
  return out;
}

export function readBackup(txt) {
  let raw;
  try { raw = JSON.parse(txt); } catch { throw new Error('El archivo no es un respaldo válido o está incompleto.'); }
  if (!obj(raw) || raw.app !== 'mis-finanzas' || !obj(raw.data)) throw new Error('Este archivo no es un respaldo de Mis finanzas.');
  if (!Number.isInteger(raw.version) || raw.version < 1) throw new Error('El respaldo no indica una versión válida.');
  if (raw.version > VERSION) throw new Error('El respaldo es de una versión más nueva de la app. Actualizá la app primero.');
  const data = emptyState();
  for (const col of COLS) {
    const src = raw.data[col] ?? {};
    if (!obj(src)) throw new Error(`Hay un problema en ${NAMES[col]}. No se importó nada.`);
    for (const [id, v] of Object.entries(src)) {
      if (id === '__proto__' || !/^[\w-]{1,80}$/.test(id) || !obj(v) || !RULES[col](v, id)) throw new Error(`Hay un dato inválido en ${NAMES[col]}. No se importó nada.`);
      data[col][id] = v;
    }
  }
  if (raw.version === 1) data.paid = upgradePaid(data);
  return { data, exportedAt: isDate(raw.exportedAt) ? raw.exportedAt : '', counts: Object.fromEntries(COLS.map(k => [k, Object.keys(data[k]).length])) };
}
