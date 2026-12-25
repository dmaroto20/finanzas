import { D, MES, add, diff, emptyState, engine, fmtIn, history, iso, money, num } from './calc.js';
import { makeBackup, readBackup } from './backup.js';
import { calendarUrl } from './calendar.js';
import * as store from './store.js';
import * as deudas from './deudas.js';
import * as alcanza from './alcanza.js';
import * as metas from './metas.js';
import * as ingresos from './ingresos.js';
import * as cierre from './cierre.js';
import * as limites from './limites.js';
import { $, bad, cash, clearBad, esc, fd, fdy, payRow, plural, uid } from './ui.js';

const today = () => iso(new Date());

let S = emptyState(), meta = {}, E = null, ready = false, editF = null, editM = null, fromHist = false, incoming = null, histCat = '', buying = '', editB = null, undo = null, tt, hasPrev = false;
const VIEWS = ['inicio', 'pagos', 'agregar', 'historial', 'cuenta', 'meses', 'metas', 'deudas', 'alcanza', 'ajustes'];

// ---------- Guardar ----------
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('mis-finanzas') : null;
async function save(entries = { state: S }) {
  try { await store.set(entries); channel?.postMessage('changed'); return true; } catch (err) {
    console.error(err);
    toast('No se pudo guardar en el teléfono. Revisá el espacio libre y descargá un respaldo.');
    return false;
  }
}
// Aplica un cambio, lo guarda y ofrece deshacerlo
function commit(change, msg, opt = {}) {
  const prev = structuredClone(S);
  change(S);
  render();
  if (msg) toast(msg, opt.label ? { label: opt.label, run: opt.run } : { label: 'Deshacer', run: () => { S = prev; render(); save(); } });
  return save();
}
if (channel) channel.onmessage = async () => { S = { ...emptyState(), ...await store.get('state') }; meta = await store.get('meta') || {}; hasPrev = !!await store.get('prev'); render(); };

// ---------- Avisos y navegación ----------
function toast(text, action) {
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append($('toast'));
  $('tText').textContent = text;
  undo = action || null;
  $('tUndo').hidden = !action;
  $('tUndo').textContent = action?.label || '';
  $('toast').hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => ($('toast').hidden = true), 7000);
}
function show() {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const v = VIEWS.find(x => '#' + x === location.hash) || 'inicio';
  document.querySelectorAll('.view').forEach(x => (x.hidden = x.id !== v));
  document.querySelectorAll('[data-nav]').forEach(a => (a.hash === '#' + ({ cuenta: 'deudas', historial: 'inicio', agregar: 'inicio', meses: 'inicio', ajustes: 'inicio' }[v] || v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (v === 'ajustes') fillCfg();
  if (v === 'historial') renderHist();
  if (v === 'cuenta' && ready) deudas.renderCuenta();
  scrollTo(0, 0);
}
const go = v => { if (location.hash === '#' + v) show(); else location.hash = v; };

// ---------- Pantallas ----------
function statusText(o) {
  const s = E.status(o), n = diff(E.today, o.date);
  if (o.g) return s === 'paid' ? 'Apartado' : 'Para apartar';
  return s === 'paid' ? 'Pagado' : s === 'late' ? 'Vencido' : n === 0 ? 'Vence hoy' : `Vence en ${n} ${n === 1 ? 'día' : 'días'}`;
}
function calLinks(f) {
  const link = (back, t) => { const u = calendarUrl(f, E.c, E.today, back); return u && `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`; };
  return `<p class="dim">Avisos en Google Calendar. Necesitan internet y se repiten solos.</p><div class="cal">${link(3, 'Avisar 3 días antes')}${link(0, 'Avisar ese día')}</div>`;
}
const configured = () => !!S.cfg.main;

function render() {
  if (!ready) return;
  E = engine(S, today());
  E.today = today();
  renderNote();
  renderCats();
  renderInicio();
  if (!$('historial').hidden) renderHist();
  renderPagos();
  deudas.render();
  metas.render();
  ingresos.render();
  cierre.render();
  limites.render();
  alcanza.render();
  if (!$('ajustes').hidden) renderAjustes();
}

function renderNote() {
  const last = meta.lastBackup || meta.firstUse;
  $('note').hidden = !configured() || !last || diff(last, E.today) < 30;
  $('noteText').textContent = meta.lastBackup ? `Tu último respaldo es del ${fd(meta.lastBackup)}.` : 'Todavía no tenés un respaldo de tus datos.';
}

const row = o => {
  const debt = !!o.d || !!S.debts[o.f?.debt];
  return payRow(o, { status: E.status(o), text: statusText(o), amount: money(E.val(o)), debt, today: E.today, note: o.f?.freq === 'anual' ? '. Sale de lo apartado' : debt ? '. Baja tu deuda' : o.g ? ', meta de ahorro' : '' });
};
function renderInicio() {
  $('welcome').hidden = configured(); $('home').hidden = !configured();
  const r = E.now, left = Math.max(1, diff(E.today, r.p.end)), free = money(Math.abs(r.free)), short = Math.round(r.free) < 0;
  const last = add(r.p.end, -1), oneMonth = r.p.start.slice(0, 7) === last.slice(0, 7);
  $('perT').textContent = `Quincena del ${oneMonth ? D(r.p.start).getDate() : fd(r.p.start)} al ${fd(last)}`;
  $('tally').innerHTML = [['Entró', r.into], ['Gastaste', r.out], ['Por pagar', r.pending]].map(([k, v]) => `<div><dt>${k}</dt><dd>${money(v)}</dd></div>`).join('');
  const m = E.months().find(x => x.month === E.today.slice(0, 7)) || { sal: 0, extra: 0, spend: 0, saved: 0 };
  $('month').innerHTML = `<dl class="facts" style="margin:0">${[['Entró', m.sal + m.extra], ['Gastaste', m.spend], ['Apartaste', m.saved], ['Te queda', m.sal + m.extra - m.spend - m.saved]].map(([k, v]) => `<div><dt>${k}</dt><dd>${money(v)}</dd></div>`).join('')}</dl><a class="link" href="#meses">Ver mes a mes</a>`;
  $('freeBill').classList.toggle('rojo', short);
  $('freeLabel').textContent = short ? 'Te hace falta' : 'Te queda libre';
  if ($('free').textContent && $('free').textContent !== free) { $('free').classList.remove('tick'); void $('free').offsetWidth; $('free').classList.add('tick'); }
  $('free').textContent = free;
  $('daily').textContent = Math.round(r.free) > 0 ? `${money(r.free / left)} por día hasta el ${fd(r.p.end)}` : `Tu próximo salario entra el ${fd(r.p.end)}`;
  if (r.trips) $('daily').textContent += `. Ya aparta ${money(r.trips)} para tus gastos por día fijo`;
  renderAhead();
  $('line').innerHTML = [...r.occs, ...E.occs(E.next)].filter(o => !E.isPaid(o)).slice(0, 3).map(row).join('') || '<p class="dim" style="padding:12px 0">No tenés pagos pendientes hasta el próximo salario.</p>';
  const from = [[E.c.bal && E.c.bal.date >= r.p.start ? 'Saldo corregido' : r.carry < 0 ? 'Faltante de antes' : 'Venía de antes', r.carry], ['Salario', r.sal], ['Ingresos extra', r.extra]].filter(x => Math.round(x[1]));
  const parts = [['Gastos fijos', r.fix - r.debt, 'fijo'], ['Deudas', r.debt, 'deuda'], ['Gastos del día a día', r.spend + r.trips, 'dia'], ['Ahorro, metas y anuales', r.save + r.res, 'aparte'], ['Libre', Math.max(0, r.free), 'libre']].filter(x => Math.round(x[1]) > 0);
  const total = parts.reduce((t, x) => t + x[1], 0);
  $('splitBar').hidden = !total;
  $('splitBar').innerHTML = parts.map(([, v, k]) => `<i class="k-${k}" style="flex-grow:${v / total}"></i>`).join('');
  $('split').innerHTML = parts.map(([n, v, k]) => `<div class="row"><i class="k-${k}"></i><span>${n}</span><span class="n">${money(v)}</span></div>`).join('')
    + `<p class="dim">Entró: ${from.map(([n, v]) => `${n.toLowerCase()} ${money(v)}`).join(', ') || money(0)}.</p>`;
  $('moves').innerHTML = [...r.mv].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0))).map(m => `<div class="item"><div class="row"><div><b>${esc(m.note || m.cat)}</b><div class="dim">${m.kind === 'ingreso' ? 'Ingreso extra' : esc(m.cat)}${m.who ? ', a ' + esc(m.who) : ''}, ${fd(m.date)}</div></div><span class="n">${m.kind === 'ingreso' ? '+' : '−'}${money(m.amount)}</span></div><div class="acts"><button class="link" data-act="editMove" data-id="${esc(m.id)}">Editar</button><button class="link" data-act="delMove" data-id="${esc(m.id)}">Eliminar</button></div></div>`).join('')
    || '<p class="dim" style="padding:12px 0">Todavía no hay movimientos. Tocá Anotar para agregar uno.</p>';
}

// Cómo queda el próximo salario, sin tener que marcar nada; las quincenas siguientes van plegadas
function renderAhead() {
  const n = E.nextPay(), short = Math.round(n.free) < 0, open = $('ahead').querySelector('details')?.open;
  const later = E.project(3).slice(2), low = later.find(x => Math.round(x.free) < 0), owed = E.owedToMe.reduce((t, m) => t + m.amount, 0);
  const parts = [[n.carry < 0 ? 'Te falta de esta quincena' : 'Te sobra de esta quincena', n.carry], ['Salario', n.sal], ['Pagos', -n.pays], ['Gastos por día fijo', -n.trips], ['Comida y gastos diarios', -n.food], ['Ahorro y otros', n.other]].filter(x => Math.round(x[1]));
  $('nextT').textContent = `Con el salario del ${fd(n.p.start)}`;
  $('ahead').innerHTML = `<p>${short ? 'Te van a faltar' : 'Te van a quedar'}</p><p class="next ${short ? 'warn' : ''}">${money(Math.abs(n.free))}</p>
<p class="dim">${short ? `No alcanza hasta el ${fd(n.p.end)}.` : E.daily ? `Libres hasta el ${fd(n.p.end)}, ya contando ${money(E.daily.value)} por día.` : `Son ${money(n.free / n.days)} por día para comida${n.trips ? '' : ', transporte'} y todo lo demás, hasta el ${fd(n.p.end)}.`}</p>
<div class="sums">${parts.map(([k, v]) => `<div class="row"><span>${k}</span><span class="n">${v > 0 ? '+' : ''}${money(v)}</span></div>`).join('')}</div>`
    + (E.daily ? '' : '<a class="link" href="#alcanza">Poner mi gasto diario</a>')
    + (owed ? `<p class="dim">No incluye ${money(owed)} que te deben.</p>` : '')
    + `<details${open ? ' open' : ''}><summary class="${low ? 'warn' : ''}">${low ? `En la quincena del ${fd(low.p.start)} te faltarían ${money(-low.free)}` : 'Ver las quincenas siguientes'}</summary>${later.map(x => `<div class="item row"><span>Del ${fd(x.p.start)}</span><span class="n ${Math.round(x.free) < 0 ? 'warn' : ''}">${money(x.free)}</span></div>`).join('')}<p class="dim">Suma lo que te sobre de las anteriores.</p></details>`;
}

// Gastos comunes que todavía no están anotados: nombre, frecuencia y mes si es anual
const COMMON = [['Luz', 'mensual'], ['Agua', 'mensual'], ['Internet', 'mensual'], ['Teléfono', 'mensual'], ['Alquiler', 'mensual'], ['Transporte', 'semanal'], ['Streaming', 'mensual'], ['Gimnasio', 'mensual'], ['Seguro', 'mensual'], ['Marchamo', 'anual', 11], ['Regalos de Navidad', 'anual', 11], ['Útiles escolares', 'anual', 0], ['Cita médica', 'anual', 0]];
const WEEK = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], ORDER = [1, 2, 3, 4, 5, 6, 0];
const cap = s => s.replace(/^./, x => x.toUpperCase());
const daysText = days => { const n = ORDER.filter(d => days.includes(d)).map(d => WEEK[d]); return cap(n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0]); };
const freqText = f => f.freq === 'semanal' ? `${daysText(f.days)}, por día` : f.freq === 'unico' ? `Una sola vez, ${fd(f.date)}` : f.freq === 'quincenal' ? 'En cada salario' : f.freq === 'anual' ? `Cada ${f.day} de ${MES[f.month]}` : `Día ${f.day} de cada mes`;
function renderPagos() {
  const block = (t, occs) => `<h2>${t}</h2><div class="panel">${occs.map(row).join('') || '<p class="dim" style="padding:12px 0">No hay pagos en esta quincena.</p>'}</div>`;
  $('due').innerHTML = block('Con el salario actual', E.now.occs) + block(`Con el salario del ${fd(E.next.start)}`, E.occs(E.next))
    + (diff(E.today, E.next.start) <= 5 ? '<button class="link" data-act="deposit">Me pagaron antes de la fecha</button>' : '');
  $('fixed').innerHTML = E.list('fixed').sort((a, b) => a.name.localeCompare(b.name, 'es')).map(f => `<div class="item row"><div><b>${esc(f.name)}</b><div class="dim">${freqText(f)}${f.from && f.from > E.today ? ', desde el ' + fd(f.from) : ''}${f.to ? ', hasta el ' + fdy(f.to) : ''}</div></div><span class="n">${cash(f.cur, f.amount)}</span><button class="link" data-act="editFix" data-id="${esc(f.id)}" aria-label="Editar ${esc(f.name)}">Editar</button></div>`).join('')
    || '<p class="dim" style="padding:12px 0">Agregá aquí alquiler, internet y suscripciones. Los préstamos van en Deudas.</p>';
  const have = E.list('fixed').map(f => f.name.toLowerCase()), miss = COMMON.map((x, i) => [...x, i]).filter(([n]) => !have.some(h => h.includes(n.toLowerCase())));
  const open = $('forgot').querySelector('details')?.open;
  $('forgot').innerHTML = miss.length ? `<details${open ? ' open' : ''}><summary>¿Se te olvida alguno?</summary><p class="dim" style="margin-bottom:12px">Tocá los que pagás. Los anuales se van apartando poco a poco en cada salario.</p><div class="cats">${miss.map(x => `<button type="button" data-act="common" data-i="${x.at(-1)}">${x[0]}</button>`).join('')}</div></details>` : '';
}

function renderAjustes() {
  $('balNow').textContent = money(E.cash);
  $('balApart').textContent = E.apart >= 1 ? ` De eso, ${money(E.apart)} está apartado.` : '';
  if (E.goalTotal >= 1) $('balApart').textContent += ` En tus metas hay ${money(E.goalTotal)}; incluilos en el saldo real.`;
  $('bInL').hidden = E.cur.start !== E.today;
  $('lastBackup').textContent = meta.lastBackup ? `Último respaldo: ${fdy(meta.lastBackup)}.` : 'Todavía no hay respaldos.';
  $('unImport').hidden = !hasPrev;
}
function fillCfg() {
  if (!ready) return;
  const c = E.c, k = Object.keys(S.sal).sort().pop(), s = S.sal[k] || {};
  $('cD1').value = c.d1; $('cD2').value = c.d2; $('cSave').value = fmtIn(c.save); $('cRate').value = fmtIn(c.rate);
  $('cS1').value = s.a ? fmtIn(s.a) : ''; $('cS2').value = s.b ? fmtIn(s.b) : '';
  $('cStartL').hidden = configured();
  $('balance').hidden = !configured();
  $('bAmt').value = ''; $('bApart').value = E.apart >= 1 ? fmtIn(E.apart) : ''; $('bIn').checked = true;
  renderAjustes();
}

// ---------- Gastos fijos ----------
MES.forEach((m, i) => $('fMon').add(new Option(m, i)));
$('fDays').innerHTML = ORDER.map(d => `<label class="check"><input type="checkbox" value="${d}" aria-label="${cap(WEEK[d])}">${cap(WEEK[d].slice(0, 3))}</label>`).join('');
const pickedDays = () => [...$('fDays').querySelectorAll(':checked')].map(x => +x.value);
$('fDays').onchange = () => ($('fDaysErr').hidden = true);
const fSync = () => {
  const q = $('fFreq').value, week = q === 'semanal';
  $('fDaysL').hidden = $('fCatL').hidden = !week;
  $('fAmtT').textContent = week ? 'Monto por día' : 'Monto';
  $('fHint').textContent = week ? 'La app aparta ese monto para cada día que falte. Si gastás menos o no vas, lo que sobre queda libre.' : 'El cambio vale para este pago y los siguientes. Los que ya marcaste como pagados no cambian.';
  $('fDayL').hidden = week || q === 'quincenal' || q === 'unico';
  $('fDateL').hidden = q !== 'unico';
  $('fSpan').hidden = q === 'unico' || q === 'anual';
  $('fMonL').hidden = q !== 'anual';
  $('fDebtL').hidden = q !== 'unico' || !E?.debts.length;
  $('fHint').hidden = !week && (!editF || q === 'unico');
  $('fConv').hidden = !editF || (q !== 'mensual' && q !== 'quincenal');
};
$('fFreq').onchange = fSync;
function openFix(id, pre) {
  editF = id || null;
  const f = id ? S.fixed[id] : { name: '', amount: '', cur: 'CRC', freq: 'mensual', day: '', month: new Date().getMonth(), ...pre };
  const done = f.freq === 'unico' && S.paid[id + '_u'];
  $('fTitle').textContent = f.freq === 'unico' && id ? 'Editar pago' : id ? 'Editar gasto fijo' : 'Nuevo gasto fijo';
  $('fName').value = f.name; $('fAmt').value = fmtIn(done ? done.amount : f.amount); $('fCur').value = done ? 'CRC' : f.cur; $('fFreq').value = f.freq; $('fDay').value = f.day || '';
  $('fMon').value = f.month ?? 0; $('fDate').value = f.date || ''; $('fFrom').value = f.from || ''; $('fTo').value = f.to || '';
  document.querySelectorAll('#fixForm [aria-invalid]').forEach(clearBad);
  $('fCal').innerHTML = id && f.freq !== 'semanal' ? calLinks(f) : '';
  const cat = f.freq === 'semanal' && f.cat || 'Transporte', names = catNames();
  $('fCat').replaceChildren(...(names.includes(cat) ? names : [...names, cat]).map(n => new Option(n, n)));
  $('fCat').value = cat;
  $('fDaysErr').hidden = true;
  for (const x of $('fDays').querySelectorAll('input')) x.checked = !!f.days?.includes(+x.value);
  $('fBuy').innerHTML = id && f.freq === 'unico' && !f.debt ? (f.cat ? [f.cat] : own().filter(k => k.who).map(k => k.name)).map(n => `<button type="button" class="link" data-act="toBuy" data-id="${esc(id)}" data-cat="${esc(n)}">${f.cat ? 'Ver como compra de' : 'Pasar al historial de'} ${esc(n)}</button>`).join('') : '';
  $('fDel').hidden = !id; $('fDebt').value = S.debts[f.debt] ? f.debt : '';
  fSync();
  $('dlg').showModal();
}
$('fixForm').onsubmit = e => {
  e.preventDefault();
  const freq = $('fFreq').value, day = +$('fDay').value || 0, amount = num($('fAmt').value), from = $('fFrom').value, to = $('fTo').value;
  if (!$('fName').value.trim()) return bad('fName', 'Escribí un nombre');
  if (!amount) return bad('fAmt', 'Escribí un monto mayor que cero');
  if (freq === 'unico' && !$('fDate').value) return bad('fDate', 'Elegí la fecha del pago');
  if ((freq === 'mensual' || freq === 'anual') && (day < 1 || day > 31 || day % 1)) return bad('fDay', 'Escribí un día entre 1 y 31');
  if (freq === 'semanal' && !pickedDays().length) { $('fDaysErr').hidden = false; return $('fDays').querySelector('input').focus(); }
  if (from && to && from > to) return bad('fTo', 'Debe ir después de la inicial');
  const id = editF || uid();
  commit(s => {
    const { days, ...old } = s.fixed[id] || {};
    if (days) delete old.cat;
    s.fixed[id] = { ...old, ...(freq === 'semanal' ? { days: pickedDays(), cat: $('fCat').value } : {}), name: $('fName').value.trim(), amount, cur: $('fCur').value, freq, day: day || 1, month: +$('fMon').value, date: $('fDate').value, from, to, debt: freq === 'unico' ? $('fDebt').value : '', created: old.created || today() };
    // Un pago único ya marcado se corrige también en lo pagado; los abonos a deudas se corrigen en Deudas
    const done = freq === 'unico' && s.paid[id + '_u'];
    if (done && !done.debt) Object.assign(done, { name: s.fixed[id].name, amount: E.crc(s.fixed[id]) });
  }, freq === 'unico' ? 'Pago guardado' : 'Gasto fijo guardado');
  $('dlg').close();
};

// ---------- Anotar rápido: monto y categoría ----------
const BASE = ['Comida', 'Transporte', 'Casa', 'Salud', 'Salidas', 'Otros'];
const own = () => Object.entries(S.cats).map(([id, k]) => ({ id, ...k }));
const catNames = () => [...own().map(k => k.name), ...BASE];
const asksWho = cat => own().some(k => k.name === cat && k.who);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
// Primero a quién le compraste hace menos; después los nombres ya guardados en la categoría
const people = cat => [...new Set([...[...Object.values(S.moves), ...E.credit].filter(m => m.who && (!cat || m.cat === cat)).sort((a, b) => (a.date < b.date ? 1 : -1)).map(m => m.who), ...own().filter(k => !cat || k.name === cat).flatMap(k => k.people || [])])];
// "ana" y "Ana " son la misma persona
const person = t => people().find(p => same(p, t)) || t.trim();

function renderCats() {
  const names = catNames(), sel = $('mCat').value;
  $('cats').innerHTML = names.map(n => `<button type="button" data-act="quick" data-cat="${esc(n)}">${esc(n)}${limites.left({ cat: n })}</button>`).join('');
  setCats(names, sel);
  $('quickFia').innerHTML = E.debts.filter(d => d.kind === 'fiado').map(d => `<button type="button" class="btn sec wide" data-act="fia" data-id="${esc(d.id)}" data-quick="1"><span>Apuntar en ${esc(d.name)}${limites.left({ debt: d.id })}</span></button>`).join('');
  $('quickFia').hidden = !$('quickFia').innerHTML;
  $('homeLinks').innerHTML = '<button type="button" class="link" data-act="review">Revisar mis cuentas</button>' + own().filter(k => k.who).map(k => `<button type="button" class="link" data-act="hist" data-cat="${esc(k.name)}">Historial de ${esc(k.name)}</button>`).join('');
  $('whoList').innerHTML = people().map(p => `<option value="${esc(p)}"></option>`).join('');
  $('catList').hidden = !own().length;
  $('catList').innerHTML = own().map(k => `<div class="item row"><div><b>${esc(k.name)}</b>${k.who ? '<div class="dim">Guarda a quién le comprás</div>' : ''}</div><button class="link" data-act="delCat" data-id="${esc(k.id)}" aria-label="Eliminar ${esc(k.name)}">Eliminar</button></div>`).join('');
}
function setCats(names, sel) {
  $('mCat').replaceChildren(...(sel && !names.includes(sel) ? [...names, sel] : names).map(n => new Option(n, n)));
  if (sel) $('mCat').value = sel;
}
$('catForm').onsubmit = e => {
  e.preventDefault();
  const name = $('kName').value.trim(), who = $('kWho').checked;
  if (!name) return bad('kName', 'Escribí un nombre');
  if ([...BASE, ...own().map(k => k.name), 'Ingreso extra'].some(n => same(n, name))) return bad('kName', 'Ya existe esa categoría');
  commit(s => (s.cats[uid()] = { name, who }), 'Categoría agregada a Inicio');
  $('catForm').reset();
};

// ---------- Compras con historial ----------
// id: una compra que se paga después, guardada como pago único
function openBuy(cat, amount = '', id = null) {
  buying = cat; editB = id;
  $('whoForm').reset();
  document.querySelectorAll('#whoForm [aria-invalid]').forEach(clearBad);
  const f = id && S.fixed[id], paid = id && S.paid[id + '_u'];
  $('wTitle').textContent = (f ? 'Editar compra de ' : 'Compra de ') + cat;
  $('wAmt').value = f ? fmtIn(paid ? paid.amount : E.crc(f)) : amount; $('wDate').max = today(); $('wDate').value = f ? f.bought || '' : today();
  $('wWho').value = f?.who || ''; $('wNote').value = f?.note || '';
  $('wOwe').checked = !!f; $('wOweL').hidden = !!f; $('wDue').value = f ? f.date : E.next.start;
  $('wDueL').hidden = !f || !!paid;
  const last = people(cat).slice(0, 6);
  $('wLast').hidden = !last.length;
  $('wLast').innerHTML = last.map(p => `<button type="button" class="link" data-act="pickWho" data-who="${esc(p)}">${esc(p)}</button>`).join('');
  whoNote();
  $('whoDlg').showModal();
  $(amount || f ? 'wWho' : 'wAmt').focus();
}
// Una compra vieja sin fecha no se sabe a qué quincena pertenece
const whoNote = () => { $('wLim').innerHTML = editB && !$('wDate').value ? '' : limites.note({ cat: buying }, num($('wAmt').value), $('wDate').value, editB); };
$('whoForm').oninput = whoNote;
$('wOwe').onchange = () => { $('wDueL').hidden = !$('wOwe').checked; };
$('whoForm').onsubmit = e => {
  e.preventDefault();
  const amount = num($('wAmt').value), who = person($('wWho').value), id = editB, owe = $('wOwe').checked, date = $('wDate').value || (id ? '' : today()), due = $('wDue').value, note = $('wNote').value.trim();
  if (!amount) return bad('wAmt', 'Escribí cuánto gastaste');
  if (!who) return bad('wWho', 'Escribí a quién');
  if (date > today()) return bad('wDate', 'Elegí hoy o una fecha pasada');
  if (owe && !due) return bad('wDue', 'Elegí cuándo la pagás');
  $('whoDlg').close();
  $('qAmt').value = '';
  if (owe) return commit(s => {
    const old = id && s.fixed[id], key = id || uid();
    s.fixed[key] = { day: 1, month: 0, from: '', to: '', created: today(), at: Date.now(), ...old, name: old ? old.name : `${buying}, ${who}`, amount, cur: 'CRC', freq: 'unico', date: due, debt: '', cat: buying, who, note, bought: date };
    if (s.paid[key + '_u']) s.paid[key + '_u'].amount = amount;
  }, id ? 'Compra guardada' : `Compra guardada. Le debés ${money(amount)} a ${who}`);
  commit(s => (s.moves[uid()] = { kind: 'gasto', amount, cat: buying, who, note, date, at: Date.now() }), `${money(amount)} en ${buying}`);
};
function renderHist() {
  if (!ready) return;
  if (!asksWho(histCat)) histCat = own().find(k => k.who)?.name || '';
  if (!histCat) return go('ajustes');
  const h = history(S.moves, histCat, today(), E.credit), n = h.last && diff(h.last, today());
  $('hTitle').textContent = histCat;
  if (!h.list.length) { $('hOut').innerHTML = '<p style="margin-top:12px">Todavía no hay compras. Cada una guardará la fecha, el monto y a quién le compraste.</p>'; return; }
  const facts = [['Debés', h.owed && money(h.owed)], ['Última compra', h.last && (n ? `Hace ${plural(n, 'día', 'días')}` : 'Hoy')], ['Este mes', money(h.month)], ['Comprás cada', h.every && plural(h.every, 'día', 'días')]].filter(x => x[1]);
  $('hOut').innerHTML = `<div class="debt-card"><dl class="facts" style="margin:0">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>
<h2>A quién</h2><div class="panel">${h.people.map(p => `<div class="item row"><div><b>${esc(p.who || 'Sin anotar')}</b><div class="dim">${plural(p.n, 'compra', 'compras')}${p.last ? `, la última el ${fdy(p.last)}` : ''}${p.owed ? `. Le debés ${money(p.owed)}` : ''}</div></div><span class="n">${money(p.total)}</span></div>`).join('')}</div>
<h2>Compras</h2><div class="panel">${h.list.map(m => `<div class="item"><div class="row"><div><b>${m.date ? fdy(m.date) : 'Sin fecha de compra'}</b><div class="dim">${esc(m.who || 'Sin anotar')}${m.note ? ', ' + esc(m.note) : ''}</div>${m.fix ? `<div class="dim">${m.owed ? `La debés, pagás el ${fd(m.due)}` : `Pagada el ${fd(m.paidOn)}`}</div>` : ''}</div><span class="n">${money(m.amount)}</span></div><div class="acts">${m.owed ? `<button class="link" data-act="payBuy" data-id="${esc(m.id)}">Ya la pagué</button>` : ''}<button class="link" data-act="${m.fix ? 'editBuy' : 'editMove'}" data-id="${esc(m.id)}">Editar</button><button class="link" data-act="${m.fix ? 'delBuy' : 'delMove'}" data-id="${esc(m.id)}">Eliminar</button></div></div>`).join('')}</div>`;
}

$('quick').onsubmit = e => { e.preventDefault(); num($('qAmt').value) ? $('cats').firstChild.focus() : bad('qAmt', 'Escribí cuánto gastaste'); };
// Con un límite pasado, pide un segundo toque antes de guardar
function askOver(ref, amount, data) {
  $('qWarn').hidden = false;
  $('qWarn').innerHTML = `${limites.note(ref, amount)}<button type="button" class="btn sec wide" style="margin-top:8px" data-sure="1" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>Guardar igual</button>`;
  $('qWarn').lastElementChild.focus();
}
$('qAmt').addEventListener('input', () => ($('qWarn').hidden = true));
function quick({ cat, sure }) {
  const amount = num($('qAmt').value);
  if (asksWho(cat)) { $('addDlg').close(); return openBuy(cat, amount ? $('qAmt').value : ''); }
  if (!amount) return bad('qAmt', 'Escribí cuánto gastaste');
  if (!sure && limites.over({ cat }, amount)) return askOver({ cat }, amount, { act: 'quick', cat });
  $('addDlg').close();
  commit(s => (s.moves[uid()] = { kind: 'gasto', amount, cat, note: '', date: today(), at: Date.now() }), `${money(amount)} en ${cat}`);
}

// ---------- Movimientos ----------
const kSync = () => {
  $('mCatL').hidden = $('mKind').value === 'ingreso';
  $('mWhoL').hidden = $('mCatL').hidden || !(asksWho($('mCat').value) || S.moves[editM]?.who);
  $('mNoteL').innerHTML = $('mCatL').hidden || S.moves[editM]?.once ? '' : limites.note({ cat: $('mCat').value }, num($('mAmt').value) * ($('mCur').value === 'USD' && E ? E.c.rate : 1), $('mDate').value, editM);
};
$('movForm').oninput = kSync;
function resetMov() { editM = null; $('movForm').reset(); $('mCat').selectedIndex = 0; kSync(); $('movTitle').textContent = 'Agregar movimiento'; clearBad($('mAmt')); }
$('movForm').onsubmit = e => {
  e.preventDefault();
  const a = num($('mAmt').value), kind = $('mKind').value, id = editM || uid();
  if (!a) return bad('mAmt', 'Escribí un monto mayor que cero');
  const who = $('mWhoL').hidden ? '' : person($('mWho').value), back = editM && location.hash === '#agregar' && fromHist ? 'historial' : 'inicio';
  if (!$('mWhoL').hidden && !who && !editM) return bad('mWho', 'Escribí a quién');
  commit(s => (s.moves[id] = { at: Date.now(), ...s.moves[id], who, kind, amount: $('mCur').value === 'USD' ? a * E.c.rate : a, cat: kind === 'ingreso' ? 'Ingreso extra' : $('mCat').value, note: $('mNote').value.trim(), date: $('mDate').value || today() }), 'Movimiento guardado');
  resetMov();
  go(back);
};

// ---------- Ajustes ----------
$('cfgForm').onsubmit = e => {
  e.preventDefault();
  const d1 = +$('cD1').value, d2 = +$('cD2').value, a = num($('cS1').value), b = num($('cS2').value), rate = num($('cRate').value), saveP = num($('cSave').value);
  if (!(d1 >= 1 && d2 <= 31 && d1 < d2 && d1 % 1 === 0 && d2 % 1 === 0)) return bad('cD2', 'Deben ir en orden, entre 1 y 31');
  if (!a && !b) return bad('cS1', 'Escribí tu salario neto');
  if (!rate || rate > 5000) return bad('cRate', 'Revisalo, por ejemplo 505,50');
  if (saveP > 100) return bad('cSave', 'Escribí entre 0 y 100');
  const first = !configured(), startBal = $('cStart').value.trim();
  commit(s => {
    const c = E.c, next = { ...s.cfg.main, d1, d2, rate, save: saveP };
    // Un cambio de días o de ahorro no debe reescribir quincenas pasadas: se congela el saldo de hoy
    if (!first && (d1 !== c.d1 || d2 !== c.d2 || saveP !== c.save)) next.bal = E.setBalance(E.cash, E.apart, Date.now());
    if (first && startBal) next.bal = E.setBalance(num(startBal), 0, Date.now());
    s.cfg.main = next;
    const nom = engine(s, today()).cur.nom;
    s.sal[nom] = { a, b };
    // Recién configurada no hay nada que revisar
    if (first) next.closed = nom;
  }, 'Ajustes guardados');
  if (first) { store.persist(); meta.firstUse ||= today(); save({ meta }); }
  go('inicio');
};
$('balForm').onsubmit = e => {
  e.preventDefault();
  if (!$('bAmt').value.trim()) return bad('bAmt', 'Escribí cuánto hay');
  const amount = num($('bAmt').value) * (/^\s*[-−]/.test($('bAmt').value) ? -1 : 1), apart = num($('bApart').value);
  if (apart > Math.max(0, amount)) return bad('bApart', 'No puede pasar del saldo');
  commit(s => (s.cfg.main = { ...s.cfg.main, bal: E.setBalance(amount, apart, Date.now(), $('bInL').hidden || $('bIn').checked) }), 'Saldo corregido');
  go('inicio');
};

// ---------- Respaldo ----------
function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function exportBackup() {
  download(`finanzas-${today()}.json`, makeBackup(S, today()), 'application/json');
  meta.lastBackup = today();
  save({ meta });
  render();
  toast('Respaldo descargado. Guardalo también fuera del teléfono.');
}
$('csv').onclick = () => {
  const q = s => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = [
    ...E.list('moves').map(m => [m.date, m.pending ? 'ingreso sin cobrar' : m.kind, m.cat, m.note, Math.round(m.amount), m.who]),
    ...Object.entries(S.paid).map(([k, v]) => [v.date, v.meta ? 'ahorro' : v.debt ? 'deuda' : 'gasto fijo', '', v.name || S.fixed[k.slice(0, k.lastIndexOf('_'))]?.name || 'Eliminado', Math.round(v.amount)]),
    ...E.list('aho').map(v => [v.date, 'ahorro', '', S.metas[v.meta]?.name || 'Eliminada', Math.round(v.amount)]),
    ...E.list('fia').map(v => [v.date, 'fiado', '', [S.debts[v.debt]?.name, v.note].filter(Boolean).join(': '), Math.round(S.debts[v.debt] ? E.toCrc(S.debts[v.debt], v.amount) : v.amount)]),
    ...E.list('dpay').map(v => [v.date, 'abono a deuda', '', S.debts[v.debt]?.name || 'Eliminada', Math.round(v.amount)]),
  ].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  download(`mis-finanzas-${today()}.csv`, '\ufeff' + [['Fecha', 'Tipo', 'Categoría', 'Detalle', 'Monto CRC', 'A quién'], ...rows].map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
};
$('file').onchange = async () => {
  const f = $('file').files[0];
  $('file').value = '';
  if (!f) return;
  try {
    if (f.size > 2e7) throw new Error('El archivo es demasiado grande para ser un respaldo.');
    incoming = readBackup(await f.text());
  } catch (err) { return toast(err.message); }
  const now = Object.fromEntries(Object.keys(incoming.counts).map(k => [k, Object.keys(S[k] || {}).length]));
  $('impInfo').textContent = incoming.exportedAt ? `Respaldo del ${fdy(incoming.exportedAt)}.` : 'Respaldo sin fecha.';
  $('impRows').innerHTML = [['Gastos fijos', 'fixed'], ['Deudas', 'debts'], ['Pagos marcados', 'paid'], ['Abonos', 'dpay'], ['Movimientos', 'moves'], ['Compras fiadas', 'fia'], ['Metas', 'metas'], ['Límites', 'lims'], ['Categorías propias', 'cats']]
    .map(([n, k]) => `<tr><th scope="row">${n}</th><td>${now[k]}</td><td>${incoming.counts[k]}</td></tr>`).join('');
  $('imp').showModal();
};
$('impOk').onclick = async () => {
  const old = S, next = incoming.data;
  $('imp').close();
  if (!await save({ state: next, prev: old, meta: { ...meta, firstUse: meta.firstUse || today() } })) return;
  meta.firstUse ||= today();
  S = next; hasPrev = true;
  store.persist();
  render(); fillCfg(); go('inicio');
  toast('Respaldo importado');
};

// ---------- Acciones ----------
const actions = {
  quick,
  add: () => { $('quick').reset(); clearBad($('qAmt')); $('qWarn').hidden = true; $('addDlg').showModal(); $('qAmt').focus(); },
  more: () => { resetMov(); $('mAmt').value = $('qAmt').value; $('qAmt').value = ''; kSync(); go('agregar'); },
  pay: ({ key }) => {
    if (S.paid[key]) return commit(s => delete s.paid[key], 'Marcado como pendiente');
    const o = [...E.now.occs, ...E.occs(E.next)].find(x => x.key === key);
    if (!o) return;
    const late = o.date < E.today && !o.g;
    commit(s => (s.paid[key] = E.payRec(o, Date.now())), late ? 'Pagado con fecha de hoy' : o.g ? 'Plata apartada para tu meta' : 'Marcado como pagado',
      late ? { label: `Lo pagué el ${fd(o.date)}`, run: () => commit(s => (s.paid[key].date = o.date), 'Fecha de pago corregida') } : {});
  },
  common: ({ i }) => { const [name, freq, month] = COMMON[i]; openFix(null, { name, freq, month: month ?? new Date().getMonth() }); $('fAmt').focus(); },
  toBuy: ({ id, cat }) => { $('dlg').close(); openBuy(cat, '', id); },
  editBuy: ({ id }) => openBuy(S.fixed[id].cat, '', id),
  delBuy: ({ id }) => commit(s => { delete s.fixed[id]; delete s.paid[id + '_u']; }, 'Compra eliminada'),
  payBuy: ({ id }) => { const f = { ...S.fixed[id], id }; commit(s => (s.paid[id + '_u'] = E.payRec({ f, id, name: f.name, date: f.date, amount: E.crc(f) }, Date.now())), 'Pagada con fecha de hoy'); },
  newFix: () => openFix(), editFix: ({ id }) => openFix(id),
  delFix: () => { const id = editF; $('dlg').close(); commit(s => delete s.fixed[id], 'Gasto fijo eliminado'); },
  editMove: ({ id }) => {
    const m = S.moves[id];
    editM = id; fromHist = !$('historial').hidden;
    $('movTitle').textContent = 'Editar movimiento';
    $('mKind').value = m.kind; $('mAmt').value = fmtIn(m.amount); $('mCur').value = 'CRC'; $('mNote').value = m.note || ''; $('mDate').value = m.date;
    $('mWho').value = m.who || '';
    if (m.kind !== 'ingreso') setCats([...$('mCat').options].map(o => o.value), m.cat);
    kSync(); go('agregar');
  },
  delMove: ({ id }) => commit(s => delete s.moves[id], 'Movimiento eliminado'),
  cancelMove: () => { const back = editM && fromHist ? 'historial' : 'inicio'; resetMov(); go(back); },
  hist: ({ cat }) => { histCat = cat; go('historial'); },
  histNew: () => openBuy(histCat),
  pickWho: ({ who }) => { $('wWho').value = who; clearBad($('wWho')); },
  delCat: ({ id }) => commit(s => { for (const k in s.lims) if (s.lims[k].cat === s.cats[id].name) delete s.lims[k]; delete s.cats[id]; }, 'Categoría eliminada. Sus compras siguen guardadas'),
  deposit: () => { const n = E.next.nom; commit(s => (s.deps[n] = { date: today(), at: Date.now() }), 'Empezó tu nuevo periodo'); },
  export: exportBackup,
  import: () => $('file').click(),
  unImport: async () => {
    const prev = await store.get('prev');
    if (!prev) return;
    const old = S;
    if (!await save({ state: prev, prev: old })) return;
    S = { ...emptyState(), ...prev }; render(); fillCfg(); toast('Volviste a los datos anteriores');
  },
  close: (_, b) => b.closest('dialog').close(),
  toast: () => { const u = undo; $('toast').hidden = true; u?.run(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act]?.(b.dataset, b); });
addEventListener('hashchange', show);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(() => { if (ready && E.today !== today()) render(); }, 60000);

const app = { state: () => S, eng: () => E, commit, toast, go, actions, calLinks, editing: () => editF, catNames, asksWho, person, askOver };
deudas.init(app);
alcanza.init(app);
metas.init(app);
ingresos.init(app);
cierre.init(app);
limites.init(app);

// ---------- Inicio y actualizaciones ----------
async function offerUpdate(reg) {
  const ask = w => toast('Hay una versión nueva de la app', { label: 'Actualizar', run: () => w.postMessage('skip') });
  if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
  });
}
(async () => {
  try {
    S = { ...emptyState(), ...await store.get('state') };
    meta = await store.get('meta') || {};
    hasPrev = !!await store.get('prev');
    ready = true;
  } catch (err) {
    console.error(err);
    $('note').hidden = false;
    $('noteText').textContent = 'No se pudieron abrir tus datos en este teléfono. Cerrá la app y volvé a abrirla.';
    $('noteGo').hidden = true;
    return;
  }
  render(); show();
  if ('serviceWorker' in navigator) {
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
    navigator.serviceWorker.register('./sw.js').then(offerUpdate).catch(console.error);
  }
})();
