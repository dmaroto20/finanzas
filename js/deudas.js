// Pantalla de Deudas: lista, formulario, simulador de abono e historial.
import { D, at, fmtIn, money, num } from './calc.js';
import * as limites from './limites.js';
import { $, bad, cash, clearBad, esc, fd, fdy, my, plural, uid } from './ui.js';

let app, account = null, editG = null, editD = null, fromFix = null, shown = null, simId = null;
const E = () => app.eng(), find = id => E().debts.find(d => d.id === id);
const nextRow = d => E().plans.get(d.id).rows.find(r => r.type === 'cuota');

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    newDebt: () => openDebt(), editDebt: ({ id }) => openDebt(find(id)), toDebt: () => { const id = app.editing(); $('dlg').close(); convert(id); },
    delDebt: () => {
      const id = editD;
      $('debtDlg').close();
      app.commit(s => { delete s.debts[id]; for (const k in s.fia) if (s.fia[k].debt === id) delete s.fia[k]; for (const k in s.lims) if (s.lims[k].debt === id) delete s.lims[k]; }, 'Deuda eliminada');
    },
    sim: ({ id }) => openSim(id), simDo: doExtra, simRaise: raise,
    fia: ({ id, quick, sure }) => charge(id, quick, sure), editFia: ({ id }) => openFia(app.state().fia[id].debt, id), delFia: () => { const id = editG; $('fiaDlg').close(); app.commit(s => delete s.fia[id], 'Compra fiada eliminada'); },
    cuenta: ({ id }) => { account = id; app.go('cuenta'); },
    delPay: ({ col, id }) => app.commit(s => delete s[col][id], 'Pago eliminado de la deuda'),
  });
  $('dKind').onchange = $('dFreq').onchange = sync;
  $('debtForm').onsubmit = saveDebt;
  $('fiaForm').onsubmit = saveFia;
  $('fiaForm').oninput = fiaNote;
  $('simForm').oninput = drawSim;
  $('simForm').onsubmit = e => e.preventDefault();
}

export function render() {
  const e = E(), list = e.debts.map(d => ({ d, bal: e.debtBal(d), p: e.plans.get(d.id) })).sort((a, b) => !a.bal - !b.bal || a.d.name.localeCompare(b.d.name, 'es'));
  const total = list.reduce((t, x) => t + e.toCrc(x.d, x.bal), 0);
  $('debtTotal').innerHTML = total ? `<div class="bill naranja"><h2>Debés en total</h2><p class="big">${money(total)}</p></div>` : list.length ? '<div class="bill verde"><h2>No debés nada</h2><p>Todas tus deudas están pagadas.</p></div>' : '<p style="margin-top:12px">Agregá un préstamo, lo que le debés a alguien o una cuenta de fiado. El pago aparecerá solo en Pagos.</p>';
  $('debts').innerHTML = list.map(({ d, bal, p }) => {
    if (d.kind === 'fiado') return fiadoCard(d, bal);
    const pct = d.orig > 0 ? Math.max(0, Math.min(100, (1 - bal / d.orig) * 100)) : 0, c = n => cash(d.cur, n), next = nextRow(d), pays = e.debtPays(d).reverse();
    const facts = bal === 0 ? [] : [['Terminás', p.never ? '' : p.end && fdy(p.end)], ['Próximo pago', next && `${c(next.pay)}<br>${fd(next.date)}`], ['Cuotas restantes', !p.never && p.count], ['Intereses por pagar', !p.never && p.interest > 0.5 && c(p.interest)]].filter(x => x[1]);
    const warn = bal === 0 ? '' : p.never ? 'La cuota no cubre los intereses: así esta deuda no baja.' : '';
    return `<article class="debt-card"><div class="row"><h2>${esc(d.name)}</h2><span class="n">${bal ? c(bal) : 'Pagada'}</span></div>
<div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
<div class="row dim"><span>${Math.floor(pct)} % pagado</span><span>de ${c(d.orig)}</span></div>
${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}${warn ? `<p class="warn" style="margin-top:12px">${warn}</p>` : bal && !p.end ? '<p class="dim" style="margin-top:12px">Agregá un abono planeado para calcular la fecha final.</p>' : ''}
<div class="acts">${bal ? `<button class="link" data-act="sim" data-id="${esc(d.id)}">Simular abono</button>` : ''}<button class="link" data-act="editDebt" data-id="${esc(d.id)}">Editar</button></div>
${pays.length ? `<details><summary>${plural(pays.length, 'pago registrado', 'pagos registrados')}</summary>${pays.map(v => `<div class="item row"><div>${fdy(v.date)}<div class="dim">${v.cuota ? 'Cuota' : 'Abono'}: ${c(v.cap || 0)} a la deuda${v.int > 0.5 ? `, ${c(v.int)} de intereses` : ''}</div></div><span class="n">${money(v.amount)}</span><button class="link" data-act="delPay" data-col="${v.col}" data-id="${esc(v.id)}" aria-label="Eliminar pago del ${fdy(v.date)}">Eliminar</button></div>`).join('')}</details>` : ''}</article>`;
  }).join('');
  $('fDebt').innerHTML = '<option value="">No</option>' + e.debts.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('');
  if (!$('cuenta').hidden) renderCuenta();
}

// ---------- Fiado en un negocio ----------
const monthOf = (d, m) => E().ledger(d).find(x => x.month === m)?.charged || 0;
function fiadoFacts(d) {
  const c = n => cash(d.cur, n), next = nextRow(d), t = D(E().today), prev = at(t.getFullYear(), t.getMonth() - 1, 1).slice(0, 7);
  const facts = [['Apuntado este mes', c(monthOf(d, E().today.slice(0, 7)))], ['El mes pasado', monthOf(d, prev) && c(monthOf(d, prev))], ['Próximo pago', next && `${c(next.pay)}<br>${fd(next.date)}`]].filter(x => x[1]);
  return `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
    + (!d.auto && E().debtBal(d) ? '<p class="dim" style="margin-top:12px">No tiene fecha de pago, así que no se descuenta de tus próximas quincenas.</p>' : '');
}
const fiadoCard = (d, bal) => `<article class="debt-card"><div class="row"><h2>${esc(d.name)}</h2><span class="n">${bal ? cash(d.cur, bal) : 'Al día'}</span></div>${fiadoFacts(d)}
<div class="acts"><button class="link" data-act="fia" data-id="${esc(d.id)}">Apuntar</button><button class="link" data-act="cuenta" data-id="${esc(d.id)}">Ver historial</button><button class="link" data-act="editDebt" data-id="${esc(d.id)}">Editar</button></div></article>`;

export function renderCuenta() {
  const d = E().debts.find(x => x.id === account && x.kind === 'fiado') || E().debts.find(x => x.kind === 'fiado');
  if (!d) return app.go('deudas');
  account = d.id;
  const bal = E().debtBal(d), c = n => cash(d.cur, n), id = esc(d.id), months = E().ledger(d);
  $('cTitle').textContent = d.name;
  $('cOut').innerHTML = `<div class="bill ${bal ? 'naranja' : 'verde'}"><h2>${bal ? 'Debés' : 'Estás al día'}</h2><p class="big">${c(bal)}</p></div>${fiadoFacts(d)}
<div class="two" style="margin-top:16px"><button class="btn" data-act="fia" data-id="${id}">Apuntar</button><button class="btn sec" data-act="sim" data-id="${id}" ${bal ? '' : 'hidden'}>Pagar</button></div>
${months.map(m => `<h2>${my(m.month + '-01').replace(/^./, x => x.toUpperCase())}</h2><p class="dim" style="margin-bottom:8px">Apuntaste ${c(m.charged)}${m.paid ? `, pagaste ${c(m.paid)}` : ''}</p><div class="panel">${m.items.map(v => `<div class="item row"><div><b>${esc(v.type === 'pago' ? 'Pago' : v.note || 'Compra')}</b><div class="dim">${fd(v.date)}</div></div><span class="n">${v.type === 'pago' ? '−' + c(v.cap || 0) : c(v.amount)}</span>${v.type === 'pago' ? `<button class="link" data-act="delPay" data-col="${v.col}" data-id="${esc(v.id)}" aria-label="Eliminar pago del ${fdy(v.date)}">Eliminar</button>` : `<button class="link" data-act="editFia" data-id="${esc(v.id)}" aria-label="Editar compra del ${fdy(v.date)}">Editar</button>`}</div>`).join('')}</div>`).join('')
    || '<p style="margin-top:20px">Todavía no has apuntado nada. Lo que apuntés suma a esta deuda, pero no baja tu dinero hasta que lo pagués.</p>'}`;
}
// Desde Inicio, con el monto ya escrito, se guarda de una vez
function charge(id, quick, sure) {
  const amount = quick ? num($('qAmt').value) : 0, d = find(id);
  if (amount && !sure && limites.over({ debt: id }, amount)) return app.askOver({ debt: id }, amount, { act: 'fia', id, quick: 1 });
  $('addDlg').close();
  if (!amount) return openFia(id);
  app.commit(s => (s.fia[uid()] = { debt: id, amount: e2d(d, amount), date: E().today, note: '', at: Date.now() }), `${money(amount)} apuntados en ${d.name}`);
}
const e2d = (d, n) => E().toDebt(d, n);
const fiaNote = () => { $('gLim').innerHTML = limites.note({ debt: account }, E().toCrc(find(account), num($('gAmt').value)), $('gDate').value, editG); };
function openFia(debt, id) {
  const v = id && app.state().fia[id], d = find(debt);
  account = debt; editG = id || null;
  document.querySelectorAll('#fiaForm [aria-invalid]').forEach(clearBad);
  $('gTitle').textContent = (id ? 'Editar compra en ' : 'Apuntar en ') + d.name;
  $('gAmt').value = v ? fmtIn(v.amount) : ''; $('gNote').value = v?.note || ''; $('gDate').value = v?.date || E().today; $('gDate').max = E().today;
  $('gDel').hidden = !id;
  fiaNote();
  $('fiaDlg').showModal();
}
function saveFia(ev) {
  ev.preventDefault();
  const amount = num($('gAmt').value), date = $('gDate').value || E().today, id = editG || uid(), debt = account;
  if (!amount) return bad('gAmt', 'Escribí un monto mayor que cero');
  if (date > E().today) return bad('gDate', 'Elegí hoy o una fecha pasada');
  $('fiaDlg').close();
  app.commit(s => (s.fia[id] = { at: Date.now(), ...s.fia[id], debt, amount, date, note: $('gNote').value.trim() }), 'Compra fiada guardada');
}

// ---------- Formulario ----------
function sync() {
  const loan = $('dKind').value === 'prestamo', tab = $('dKind').value === 'fiado';
  $('dLibre').hidden = $('dLibre').disabled = !tab;
  if (!tab && $('dFreq').value === 'libre') $('dFreq').value = 'mensual';
  const two = $('dFreq').value === 'quincenal', free = $('dFreq').value === 'libre';
  $('dOrigL').hidden = $('dCuotaL').hidden = tab;
  $('dName').placeholder = tab ? 'El súper' : loan ? 'Préstamo del carro' : 'Ana';
  $('dHelp').textContent = tab ? 'En la fecha de pago la app cuenta todo lo que debás. Si pagás solo una parte, usá Pagar.' : 'El banco puede redondear distinto. Si tu saldo no calza, editalo aquí.';
  $('dLoan').hidden = !loan;
  $('dCuotaT').textContent = loan ? 'Cuota' : 'Abono planeado (opcional)';
  $('dNextL').hidden = two || free; $('dPayL').hidden = !two || tab;
}
function openDebt(d, pre = {}) {
  const e = E(), v = { name: '', kind: 'prestamo', orig: '', rate: '', cuota: '', ins: '', cur: 'CRC', freq: 'mensual', ...d, ...pre }, next = d && nextRow(d);
  editD = d?.id || null;
  fromFix = pre.fix || null;
  $('dTitle').textContent = d ? 'Editar deuda' : fromFix ? 'Convertir en deuda' : 'Nueva deuda';
  $('dKind').value = v.kind; $('dName').value = v.name; $('dBal').value = d ? fmtIn(e.debtBal(d)) : fmtIn(pre.bal ?? ''); $('dOrig').value = fmtIn(v.orig);
  $('dCur').value = v.cur; $('dCur').disabled = !!d; $('dRate').value = v.rate ? fmtIn(v.rate) : ''; $('dCuota').value = v.cuota ? fmtIn(v.cuota) : ''; $('dIns').value = v.ins ? fmtIn(v.ins) : '';
  const tab = v.kind === 'fiado', t = D(e.today);
  // Una cuenta de fiado no se convierte en préstamo ni al revés
  $('dKind').disabled = !!d && tab; $('dKind').options[2].disabled = !!pre.fix || (!!d && !tab);
  $('dLibre').disabled = false;
  $('dFreq').value = tab && !v.auto ? 'libre' : v.freq;
  const month = i => at(t.getFullYear(), t.getMonth() + i, d?.day || 1);
  const date = pre.next || next?.date || (d && tab ? (month(0) > e.today ? month(0) : month(1)) : ''), pays = e.P.slice(e.i0);
  $('dNext').value = date;
  $('dPay').innerHTML = pays.map(p => `<option value="${p.nom}">${fdy(p.start)}</option>`).join('');
  $('dPay').value = (pays.find(p => p.start === date) || pays[1]).nom;
  shown = { bal: $('dBal').value, next: $('dNext').value, pay: $('dPay').value, freq: v.freq };
  document.querySelectorAll('#debtForm [aria-invalid]').forEach(clearBad);
  $('dCal').innerHTML = d && d.cuota && next ? app.calLinks({ name: d.name, freq: d.freq, day: d.day, from: d.from, to: e.plans.get(d.id).end || '' }) : '';
  $('dDel').hidden = !d;
  sync();
  $('debtDlg').showModal();
}
function saveDebt(ev) {
  ev.preventDefault();
  const loan = $('dKind').value === 'prestamo', tab = $('dKind').value === 'fiado', auto = $('dFreq').value !== 'libre', freq = auto ? $('dFreq').value : 'mensual', bal = num($('dBal').value), orig = (!tab && num($('dOrig').value)) || bal, cuota = tab ? 0 : num($('dCuota').value);
  const rate = loan ? num($('dRate').value) : 0, ins = loan ? num($('dIns').value) : 0, old = editD && app.state().debts[editD];
  const next = freq === 'quincenal' ? $('dPay').value : $('dNext').value;
  if (!$('dName').value.trim()) return bad('dName', 'Escribí un nombre');
  if (!bal && !old && !tab) return bad('dBal', 'Escribí cuánto debés hoy');
  if (orig < bal) return bad('dOrig', 'No puede ser menor que el saldo');
  if (loan && !cuota) return bad('dCuota', 'Escribí la cuota');
  if (rate > 100) return bad('dRate', 'Revisala, por ejemplo 18,5');
  if (ins && ins >= cuota) return bad('dIns', 'Debe ser menor que la cuota');
  if ((cuota || (tab && auto && freq === 'mensual')) && !next) return bad('dNext', 'Elegí la fecha del próximo pago');
  const id = editD || fromFix || uid(), fix = fromFix;
  // Si no tocaste la fecha, se conserva el calendario para no esconder cuotas vencidas
  const same = old && freq === shown.freq && (freq === 'quincenal' ? $('dPay').value === shown.pay : $('dNext').value === shown.next);
  const when = tab ? { from: '', day: auto && freq === 'mensual' ? D(next).getDate() : 1, auto } : same ? { from: old.from, day: old.day } : { from: next, day: next && freq === 'mensual' ? D(next).getDate() : 1 };
  const fresh = !old || $('dBal').value !== shown.bal;
  app.commit(s => {
    s.debts[id] = { created: E().today, ...old, name: $('dName').value.trim(), kind: $('dKind').value, orig, cur: $('dCur').value, rate, cuota, ins, freq, ...when,
      bal: fresh ? bal : old.bal, balAt: fresh ? Date.now() : old.balAt };
    if (fix) delete s.fixed[fix];
  }, 'Deuda guardada');
  $('debtDlg').close();
  app.go('deudas');
}

// Un gasto fijo que en realidad es una deuda: conserva su id y los pagos ya marcados
function convert(id) {
  const e = E(), f = { ...app.state().fixed[id], id };
  const next = e.P.slice(e.i0).flatMap(e.occs).find(o => o.id === id && !e.isPaid(o));
  let bal = '';
  if (f.to && next) {
    let n = 0;
    const t = D(next.date);
    for (let i = 0; i < 600; i++) for (const day of f.freq === 'quincenal' ? [e.c.d1, e.c.d2] : [f.day]) {
      const d = at(t.getFullYear(), t.getMonth() + i, day);
      if (e.inSpan(f, d) && d >= next.date) n++;
    }
    bal = n * f.amount;
  }
  openDebt(null, { fix: id, name: f.name, kind: 'persona', cur: f.cur, cuota: f.amount, freq: f.freq, bal, next: next?.date || '' });
}

// ---------- Simulador ----------
function openSim(id) {
  simId = id;
  const tab = find(id).kind === 'fiado';
  $('sTitle').textContent = (tab ? 'Pagar a ' : 'Abono extra a ') + find(id).name;
  $('simForm').reset();
  $('sModeL').hidden = tab;
  if (tab) $('sAmt').value = fmtIn(E().debtBal(find(id)));
  $('sEach').hidden = !find(id).cuota;
  $('sDate').value = E().today;
  $('sCur').textContent = find(id).cur === 'USD' ? 'Monto en dólares' : 'Monto';
  drawSim();
  $('simDlg').showModal();
}
function readSim() {
  const d = find(simId), each = $('sMode').value === 'each', amount = num($('sAmt').value), date = $('sDate').value || E().today;
  return { d, each, amount, date, extra: each ? { each: amount } : { once: amount, date } };
}
function drawSim() {
  const { d, each, amount, date, extra } = readSim(), e = E(), c = n => cash(d.cur, n);
  $('sDateL').hidden = each;
  $('sDo').hidden = each || !amount; $('sRaise').hidden = !each || !amount;
  $('sDo').textContent = date > e.today ? `Programar para el ${fd(date)}` : 'Registrar abono';
  $('sRaise').textContent = `Subir mi cuota a ${c(d.cuota + amount)}`;
  if (d.kind === 'fiado') {
    const left = Math.max(0, e.debtBal(d) - amount), row = nextRow(d), counted = row && row.date < e.cur.end ? row.pay : 0;
    const free = e.now.free + e.toCrc(d, Math.min(counted, amount) - Math.min(amount, e.debtBal(d)));
    $('sDo').textContent = date > e.today ? $('sDo').textContent : 'Registrar pago';
    $('simOut').innerHTML = amount ? `<p><b>${left ? `Te quedarían ${c(left)} por pagar.` : 'Quedás al día.'}</b></p>${date >= e.cur.end ? '' : `<p class="${free < 0 ? 'warn' : 'dim'}">${free < 0 ? `Te faltarían ${money(-free)} esta quincena.` : `Te quedarían ${money(free)} libres esta quincena.`}</p>`}` : '';
    return;
  }
  if (!amount) { $('simOut').innerHTML = '<p class="dim">Escribí un monto para ver cuánto antes terminás. Probar no cambia tus datos.</p>'; return; }
  const a = e.plan(d), b = e.plan(d, extra), row = (n, x, y) => `<tr><th scope="row">${n}</th><td>${x}</td><td>${y}</td></tr>`;
  const end = p => (p.never ? 'Nunca' : p.end ? my(p.end) : 'Sin fecha');
  const fewer = a.count - b.count, saved = a.interest - b.interest;
  let head = '';
  if (!b.never && !a.never && b.end && a.end) head = fewer > 0 ? `Terminás ${plural(fewer, 'cuota', 'cuotas')} antes${saved > 0.5 ? ` y te ahorrás ${c(saved)} en intereses` : ''}.` : saved > 0.5 ? `Te ahorrás ${c(saved)} en intereses y la última cuota baja.` : 'Terminás en la misma fecha, con una última cuota más baja.';
  else if (a.never && !b.never) head = 'Con este abono la deuda sí se termina.';
  else if (b.never) head = 'Todavía no alcanza para que la deuda baje.';
  else head = b.end ? 'Con esto terminás de pagarla.' : `Te quedarían ${c(b.left)} por pagar.`;
  const free = e.now.free - e.toCrc(d, Math.min(amount, e.debtBal(d)));
  $('simOut').innerHTML = `<p><b>${head}</b></p><table><thead><tr><td></td><th scope="col">Ahora</th><th scope="col">Con abono</th></tr></thead><tbody>${row('Final', end(a), end(b))}${d.cuota ? row('Cuotas', a.never ? 'No aplica' : a.count, b.never ? 'No aplica' : b.count) : ''}${d.rate ? row('Intereses', a.never ? 'No aplica' : c(a.interest), b.never ? 'No aplica' : c(b.interest)) : ''}</tbody></table>`
    + (each || date >= e.cur.end ? '' : `<p class="${free < 0 ? 'warn' : 'dim'}">${free < 0 ? `Te faltarían ${money(-free)} esta quincena.` : `Te quedarían ${money(free)} libres esta quincena.`}</p>`);
}
function doExtra() {
  const { d, amount, date } = readSim(), e = E(), cap = Math.min(amount, e.debtBal(d));
  if (!cap) return;
  if (date > e.today) app.commit(s => (s.fixed[uid()] = { name: `Abono a ${d.name}`, amount: cap, cur: d.cur, freq: 'unico', day: 1, month: 0, date, from: '', to: '', created: e.today, debt: d.id }), 'Abono programado. Lo vas a ver en Pagos.');
  else app.commit(s => (s.dpay[uid()] = { debt: d.id, name: d.name, amount: e.toCrc(d, cap), cap, date, at: Date.now() }), 'Abono registrado');
  $('simDlg').close();
}
function raise() {
  const { d, amount } = readSim();
  app.commit(s => (s.debts[d.id].cuota = d.cuota + amount), 'Cuota actualizada');
  $('simDlg').close();
}
