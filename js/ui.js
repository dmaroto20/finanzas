// Ayudas de pantalla que comparten todos los módulos.
import { D, MES, fmtIn, money } from './calc.js';

export const $ = i => document.getElementById(i);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const fd = s => { const d = D(s); return d.getDate() + ' de ' + MES[d.getMonth()]; };
export const fdy = s => fd(s) + ' de ' + D(s).getFullYear();
export const my = s => MES[D(s).getMonth()] + ' de ' + D(s).getFullYear();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const cash = (cur, n) => (cur === 'USD' ? '$' + fmtIn(n) : money(n));

// Error junto al campo; se quita al corregirlo
export function bad(id, text) {
  const f = $(id), label = f.closest('label');
  clearBad(f);
  const e = Object.assign(document.createElement('span'), { className: 'err', id: id + 'Err', textContent: text });
  label.append(e);
  f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', e.id);
  f.focus();
}
export function clearBad(f) { $(f.id + 'Err')?.remove(); f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby'); }
for (const t of ['input', 'change']) document.addEventListener(t, e => { if (e.target.id && e.target.getAttribute('aria-invalid')) clearBad(e.target); });

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
// Fila de pago: fecha, nombre (tocarlo abre la edición), monto y botón para marcarlo
export function payRow(o, { status, text, amount, debt, today, note = '' }) {
  const d = D(o.date), tone = status || (o.date === today ? 'today' : debt ? 'debt' : '');
  return `<div class="pay"><div class="day ${tone}" aria-hidden="true">${d.getDate()}<small>${MES[d.getMonth()].slice(0, 3)}</small></div><button class="edit" data-act="${o.d ? 'editDebt' : o.g ? 'editGoal' : 'editFix'}" data-id="${esc(o.id)}"><b>${esc(o.name)}</b><span class="dim"><span class="st ${status}">${text}</span>${note}</span><span class="go">Editar</span></button><span class="n">${amount}</span><button class="chk" aria-pressed="${status === 'paid'}" aria-label="${esc(o.name)}, ${fd(o.date)}: pagado" data-act="pay" data-key="${esc(o.key)}"><span>${CHECK}</span></button></div>`;
}
