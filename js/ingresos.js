// Ingresos extra, su reparto y control mes a mes. Lo que todavía deben por un trabajo no cuenta como dinero.
import { D, MES, fmtIn, money, num } from './calc.js';
import { $, bad, clearBad, esc, fd, my, plural, uid } from './ui.js';

let app, editI = null, shared = 0;
const E = () => app.eng();

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    newInc: () => openInc(), editInc: ({ id }) => openInc(id),
    delInc: () => { const id = editI; $('incDlg').close(); app.commit(s => delete s.moves[id], 'Ingreso eliminado'); },
    gotInc: ({ id }) => {
      const { amount } = app.state().moves[id];
      app.commit(s => { delete s.moves[id].pending; Object.assign(s.moves[id], { date: E().today, at: Date.now() }); }, null);
      openShare(amount);
    },
  });
  $('iPend').onchange = sync;
  $('shareForm').oninput = e => { if (e.target.id === 'pDay') suggest(); drawShare(); };
  $('shareForm').onsubmit = saveShare;
  $('incForm').onsubmit = save;
}

export function render() {
  const e = E(), wait = e.owedToMe, months = e.months();
  $('mWait').innerHTML = wait.length ? `<h2>Te deben</h2><div class="panel">${wait.map(m => `<div class="item"><div class="row"><div><b>${esc(m.note || 'Trabajo extra')}</b><div class="dim">${m.date < e.today ? 'Lo esperabas' : 'Lo esperás'} el ${fd(m.date)}</div></div><span class="n">${money(m.amount)}</span></div><div class="acts"><button class="link" data-act="gotInc" data-id="${esc(m.id)}">Ya me pagaron</button><button class="link" data-act="editInc" data-id="${esc(m.id)}">Editar</button></div></div>`).join('')}</div><p class="dim" style="margin-top:8px">No cuenta como libre hasta que te paguen.</p>` : '';
  $('mOut').innerHTML = months.map(m => {
    const left = m.sal + m.extra - m.spend - m.saved, name = MES[D(m.month + '-01').getMonth()];
    const facts = [['Salario', money(m.sal)], ['Ingresos extra', money(m.extra)], ['Gastaste', money(m.spend)], [m.saved < 0 ? 'Sacaste de ahorros' : 'Apartaste', money(Math.abs(m.saved))]];
    return `<article class="debt-card"><div class="row"><h2>${my(m.month + '-01').replace(/^./, x => x.toUpperCase())}</h2></div>
<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
<p style="margin-top:12px" class="${Math.round(left) < 0 ? 'warn' : ''}"><b>${Math.round(left) < 0 ? `En ${name} salió ${money(-left)} más de lo que entró.` : `De ${name} te quedó ${money(left)}.`}</b></p>
${m.items.length ? `<details><summary>${plural(m.items.length, 'ingreso extra', 'ingresos extra')}</summary>${m.items.map(v => `<div class="item row"><div>${esc(v.note || 'Trabajo extra')}<div class="dim">${fd(v.date)}</div></div><span class="n">+${money(v.amount)}</span><button class="link" data-act="editInc" data-id="${esc(v.id)}" aria-label="Editar ingreso del ${fd(v.date)}">Editar</button></div>`).join('')}</details>` : ''}</article>`;
  }).join('') || '<p style="margin-top:12px">Aquí vas a ver, mes a mes, cuánto entró, cuánto gastaste y cuánto apartaste.</p>';
}

function sync() {
  const wait = $('iPend').checked;
  $('iDateT').textContent = wait ? '¿Cuándo te pagan?' : 'Fecha';
  $('iDate').max = wait ? '' : E().today;
}
function openInc(id = null) {
  const v = id && app.state().moves[id];
  const typed = $('addDlg').open ? $('qAmt').value : '';
  $('addDlg').close();
  editI = id;
  $('incForm').reset();
  document.querySelectorAll('#incForm [aria-invalid]').forEach(clearBad);
  $('iTitle').textContent = v ? 'Editar ingreso' : 'Ingreso extra';
  $('iAmt').value = v ? fmtIn(v.amount) : typed; $('iNote').value = v?.note || ''; $('iDate').value = v?.date || E().today; $('iPend').checked = !!v?.pending;
  $('iDel').hidden = !v;
  sync();
  $('incDlg').showModal();
}
function save(ev) {
  ev.preventDefault();
  const e = E(), amount = num($('iAmt').value) * ($('iCur').value === 'USD' ? e.c.rate : 1), pending = $('iPend').checked, date = $('iDate').value || e.today;
  const id = editI || uid(), was = editI && app.state().moves[editI], fresh = !pending && (!was || was.pending), free = e.now.free;
  if (!amount) return bad('iAmt', 'Escribí un monto mayor que cero');
  if (!pending && date > e.today) return bad('iDate', 'Si todavía no te pagan, marcá la casilla');
  $('incDlg').close();
  app.commit(s => {
    const { pending: was, ...old } = s.moves[id] || {};
    s.moves[id] = { cat: 'Ingreso extra', ...old, at: !was && old.at ? old.at : Date.now(), kind: 'ingreso', amount, note: $('iNote').value.trim(), date, ...(pending ? { pending: true } : {}) };
  }, pending ? 'Guardado. Cuenta cuando te paguen' : 'Ingreso guardado');
  // Un ingreso viejo que ya está dentro del saldo no se reparte otra vez
  if (fresh && E().now.free - free > amount - 1) { $('toast').hidden = true; openShare(amount); }
}

// ---------- Reparto: primero lo que falta, después deudas sin fecha, después metas ----------
function openShare(amount) {
  shared = amount;
  $('shareForm').reset();
  document.querySelectorAll('#shareForm [aria-invalid]').forEach(clearBad);
  $('pTitle').textContent = `Entraron ${money(amount)}`;
  $('pDayL').hidden = !!E().daily;
  suggest(); drawShare();
  $('shareDlg').showModal();
}
const day = () => E().daily?.value ?? ($('pDay').value.trim() ? num($('pDay').value) : undefined);
function suggest() {
  const e = E(), r = e.share(shared, day()), low = Math.round(r.low.free), when = r.low.p === e.cur ? 'esta quincena' : `en la quincena del ${fd(r.low.p.start)}`;
  $('pKeep').hidden = day() == null;
  $('pKeep').innerHTML = low < 0 ? `<b>Dejalo todo en tu cuenta.</b> Aun con esta plata te faltarían ${money(-low)} ${when}.`
    : r.keep >= shared ? `<b>Dejalo todo en tu cuenta.</b> Lo vas a necesitar ${when}.`
    : r.keep >= 1 ? `<b>Dejá ${money(r.keep)} en tu cuenta.</b> Lo vas a necesitar ${when}.` : 'Tus próximas quincenas ya están cubiertas.';
  const input = (id, kind, key, text, hint, put) => `<label>${text}<input id="${id}" data-${kind}="${esc(key)}" inputmode="decimal" autocomplete="off" placeholder="0" value="${put >= 1 ? fmtIn(Math.round(put)) : ''}"><span class="dim">${hint}</span></label>`;
  $('pRows').innerHTML = r.loose.map((x, i) => input('pD' + i, 'debt', x.d.id, `Pagar a ${esc(x.d.name)}`, `Debés ${money(x.bal)}`, x.put)).join('')
    + r.goals.map((x, i) => input('pG' + i, 'goal', x.g.id, `Apartar para ${esc(x.g.name)}`, `Te faltan ${money(x.left)}`, x.put)).join('');
  $('pDo').hidden = !r.loose.length && !r.goals.length && !!e.daily;
}
const parts = () => [...$('pRows').querySelectorAll('input')].map(x => ({ id: x.id, debt: x.dataset.debt, goal: x.dataset.goal, amount: num(x.value) })).filter(x => x.amount);
function drawShare() {
  const e = E(), put = parts().reduce((t, x) => t + x.amount, 0), r = e.share(shared, day());
  const spare = day() == null ? null : r.low.free - put, bad = spare != null && Math.round(spare) < 0;
  $('pOut').innerHTML = (put || $('pRows').children.length ? `<p><b>${put > shared ? `Repartiste ${money(put - shared)} más de lo que entró.` : `En tu cuenta quedan ${money(shared - put)} de este ingreso.`}</b></p>` : '')
    + (put && bad ? `<p class="warn">Con este reparto te faltarían ${money(-spare)} ${r.low.p === e.cur ? 'esta quincena' : `en la quincena del ${fd(r.low.p.start)}`}.</p>` : '');
}
function saveShare(ev) {
  ev.preventDefault();
  const e = E(), list = parts(), daily = e.daily ? undefined : day(), put = list.reduce((t, x) => t + x.amount, 0);
  if (put > shared + 1) return bad(list.at(-1).id, 'La suma pasa de lo que entró');
  for (const x of list) {
    const d = x.debt && e.debts.find(v => v.id === x.debt), g = x.goal && e.goals.find(v => v.id === x.goal), max = d ? e.toCrc(d, e.debtBal(d)) : g.price - e.goalSaved(g);
    if (x.amount > max + 1) return bad(x.id, `Como máximo ${money(max)}`);
  }
  $('shareDlg').close();
  if (!put && daily === undefined) return;
  app.commit(s => {
    if (daily !== undefined) s.cfg.main.daily = daily;
    for (const x of list) {
      if (x.goal) s.aho[uid()] = { meta: x.goal, amount: x.amount, date: e.today, at: Date.now() };
      else {
        const d = e.debts.find(v => v.id === x.debt), cap = Math.min(e.debtBal(d), e.toDebt(d, x.amount));
        s.dpay[uid()] = { debt: d.id, name: d.name, amount: x.amount, cap, date: e.today, at: Date.now() };
      }
    }
  }, put ? 'Reparto guardado' : 'Gasto diario guardado');
}
