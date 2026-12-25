// Pantalla de Deudas: lista, formulario, simulador de abono e historial.
import { D, at, fmtIn, money, num } from './calc.js';
import { $, bad, cash, clearBad, esc, fd, fdy, my, plural, uid } from './ui.js';

let app, editD = null, fromFix = null, shown = null, simId = null;
const E = () => app.eng(), find = id => E().debts.find(d => d.id === id);
const nextRow = d => E().plans.get(d.id).rows.find(r => r.type === 'cuota');

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    newDebt: () => openDebt(), editDebt: ({ id }) => openDebt(find(id)), toDebt: () => { const id = app.editing(); $('dlg').close(); convert(id); },
    delDebt: () => { const id = editD; $('debtDlg').close(); app.commit(s => delete s.debts[id], 'Deuda eliminada'); },
    sim: ({ id }) => openSim(id), simDo: doExtra, simRaise: raise,
    delPay: ({ col, id }) => app.commit(s => delete s[col][id], 'Pago eliminado de la deuda'),
  });
  $('dKind').onchange = $('dFreq').onchange = sync;
  $('debtForm').onsubmit = saveDebt;
  $('simForm').oninput = drawSim;
  $('simForm').onsubmit = e => e.preventDefault();
}

export function render() {
  const e = E(), list = e.debts.map(d => ({ d, bal: e.debtBal(d), p: e.plans.get(d.id) })).sort((a, b) => !a.bal - !b.bal || a.d.name.localeCompare(b.d.name, 'es'));
  const total = list.reduce((t, x) => t + e.toCrc(x.d, x.bal), 0);
  $('debtTotal').innerHTML = total ? `<div class="bill naranja"><h2>Debés en total</h2><p class="big">${money(total)}</p></div>` : list.length ? '<div class="bill verde"><h2>No debés nada</h2><p>Todas tus deudas están pagadas.</p></div>' : '<p style="margin-top:12px">Agregá un préstamo o lo que le debés a alguien. La cuota aparecerá sola en Pagos.</p>';
  $('debts').innerHTML = list.map(({ d, bal, p }) => {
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
}

// ---------- Formulario ----------
function sync() {
  const loan = $('dKind').value === 'prestamo', two = $('dFreq').value === 'quincenal';
  $('dLoan').hidden = !loan;
  $('dCuotaT').textContent = loan ? 'Cuota' : 'Abono planeado (opcional)';
  $('dNextL').hidden = two; $('dPayL').hidden = !two;
}
function openDebt(d, pre = {}) {
  const e = E(), v = { name: '', kind: 'prestamo', orig: '', rate: '', cuota: '', ins: '', cur: 'CRC', freq: 'mensual', ...d, ...pre }, next = d && nextRow(d);
  editD = d?.id || null;
  fromFix = pre.fix || null;
  $('dTitle').textContent = d ? 'Editar deuda' : fromFix ? 'Convertir en deuda' : 'Nueva deuda';
  $('dKind').value = v.kind; $('dName').value = v.name; $('dBal').value = d ? fmtIn(e.debtBal(d)) : fmtIn(pre.bal ?? ''); $('dOrig').value = fmtIn(v.orig);
  $('dCur').value = v.cur; $('dCur').disabled = !!d; $('dRate').value = v.rate ? fmtIn(v.rate) : ''; $('dCuota').value = v.cuota ? fmtIn(v.cuota) : ''; $('dIns').value = v.ins ? fmtIn(v.ins) : '';
  $('dFreq').value = v.freq;
  const date = pre.next || next?.date || '', pays = e.P.slice(e.i0);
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
  const loan = $('dKind').value === 'prestamo', freq = $('dFreq').value, bal = num($('dBal').value), orig = num($('dOrig').value) || bal, cuota = num($('dCuota').value);
  const rate = loan ? num($('dRate').value) : 0, ins = loan ? num($('dIns').value) : 0, old = editD && app.state().debts[editD];
  const next = freq === 'quincenal' ? $('dPay').value : $('dNext').value;
  if (!$('dName').value.trim()) return bad('dName', 'Escribí un nombre');
  if (!bal && !old) return bad('dBal', 'Escribí cuánto debés hoy');
  if (orig < bal) return bad('dOrig', 'No puede ser menor que el saldo');
  if (loan && !cuota) return bad('dCuota', 'Escribí la cuota');
  if (rate > 100) return bad('dRate', 'Revisala, por ejemplo 18,5');
  if (ins && ins >= cuota) return bad('dIns', 'Debe ser menor que la cuota');
  if (cuota && !next) return bad('dNext', 'Elegí la fecha del próximo pago');
  const id = editD || fromFix || uid(), fix = fromFix;
  // Si no tocaste la fecha, se conserva el calendario para no esconder cuotas vencidas
  const same = old && freq === shown.freq && (freq === 'quincenal' ? $('dPay').value === shown.pay : $('dNext').value === shown.next);
  const when = same ? { from: old.from, day: old.day } : { from: next, day: next && freq === 'mensual' ? D(next).getDate() : 1 };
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
  $('sTitle').textContent = 'Abono extra a ' + find(id).name;
  $('simForm').reset();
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
