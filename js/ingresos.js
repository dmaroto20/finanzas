// Ingresos extra y control mes a mes. Lo que todavía deben por un trabajo no cuenta como dinero.
import { D, MES, fmtIn, money, num } from './calc.js';
import { $, bad, clearBad, esc, fd, my, plural, uid } from './ui.js';

let app, editI = null;
const E = () => app.eng();

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    newInc: () => openInc(), editInc: ({ id }) => openInc(id),
    delInc: () => { const id = editI; $('incDlg').close(); app.commit(s => delete s.moves[id], 'Ingreso eliminado'); },
    gotInc: ({ id }) => app.commit(s => { delete s.moves[id].pending; Object.assign(s.moves[id], { date: E().today, at: Date.now() }); }, 'Ingreso recibido con fecha de hoy'),
  });
  $('iPend').onchange = sync;
  $('iGoal').onchange = sync;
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
  // Apartar para una meta sí es plata real, no simulación
  $('iGoalL').hidden = wait || !!editI || !E().goals.some(g => !g.done);
  $('iPartL').hidden = $('iGoalL').hidden || !$('iGoal').value;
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
  $('iGoal').innerHTML = '<option value="">No apartar</option>' + E().goals.filter(g => !g.done).map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('');
  $('iDel').hidden = !v;
  sync();
  $('incDlg').showModal();
}
function save(ev) {
  ev.preventDefault();
  const e = E(), amount = num($('iAmt').value) * ($('iCur').value === 'USD' ? e.c.rate : 1), pending = $('iPend').checked, date = $('iDate').value || e.today;
  const goal = $('iPartL').hidden ? '' : $('iGoal').value, part = goal ? num($('iPart').value) : 0, id = editI || uid();
  if (!amount) return bad('iAmt', 'Escribí un monto mayor que cero');
  if (!pending && date > e.today) return bad('iDate', 'Si todavía no te pagan, marcá la casilla');
  if (goal && !part) return bad('iPart', 'Escribí cuánto apartar');
  if (part > amount) return bad('iPart', 'No puede ser más que el ingreso');
  $('incDlg').close();
  app.commit(s => {
    const { pending: was, ...old } = s.moves[id] || {};
    s.moves[id] = { cat: 'Ingreso extra', ...old, at: !was && old.at ? old.at : Date.now(), kind: 'ingreso', amount, note: $('iNote').value.trim(), date, ...(pending ? { pending: true } : {}) };
    if (part) s.aho[uid()] = { meta: goal, amount: part, date, at: Date.now() };
  }, pending ? 'Guardado. Cuenta cuando te paguen' : part ? `Ingreso guardado y ${money(part)} apartados` : 'Ingreso guardado');
}
