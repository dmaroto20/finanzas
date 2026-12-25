// Límites por quincena para una categoría o un fiado. Avisan antes de guardar, nunca bloquean.
import { fmtIn, money, num } from './calc.js';
import { $, clearBad, esc, uid } from './ui.js';

let app;
const E = () => app.eng();
const refs = () => [...app.catNames().map(cat => ({ cat })), ...E().debts.filter(d => d.kind === 'fiado').map(d => ({ debt: d.id, name: d.name }))];
const find = r => E().limits.find(l => (r.debt ? l.debt === r.debt : !l.debt && l.cat === r.cat));

export function init(a) {
  app = a;
  app.actions.limits = open;
  $('limForm').onsubmit = save;
}

export function render() {
  const list = E().limits;
  $('limits').innerHTML = list.length ? list.map(l => {
    const past = Math.round(l.left) < 0, near = !past && l.used >= l.amount * .8;
    return `<div class="item"><div class="row"><b>${esc(l.name)}</b><span class="n ${past ? 'warn' : ''}">${past ? `Te pasaste ${money(-l.left)}` : `Quedan ${money(l.left)}`}</span></div>
<div class="bar limit ${past ? 'past' : near ? 'near' : ''}" aria-hidden="true"><i style="width:${Math.min(100, l.used / l.amount * 100)}%"></i></div><p class="dim">Llevás ${money(l.used)} de ${money(l.amount)}</p></div>`;
  }).join('') : '<p class="dim" style="padding:12px 0">Poné un tope a lo que más se te va. La app te avisa antes de pasarte.</p>';
  $('limGo').textContent = list.length ? 'Cambiar límites' : 'Poner límites';
}

// Aviso para mostrar mientras se escribe una compra
export function note(ref, amount, date, skip) {
  const l = amount > 0 && E().limitAfter(ref, amount, date || undefined, skip);
  if (!l) return '';
  return Math.round(l.left) < 0 ? `<p class="warn">Con esto te pasás ${money(-l.left)} de tu límite de ${esc(l.name)}.</p>` : `<p class="dim">Te quedarían ${money(l.left)} de tu límite de ${esc(l.name)}.</p>`;
}
export const over = (ref, amount) => { const l = E().limitAfter(ref, amount); return !!l && Math.round(l.left) < 0; };
// Lo que queda, dentro del botón de la categoría
export const left = ref => { const l = find(ref); return l ? `<small>${Math.round(l.left) < 0 ? 'Límite pasado' : `Quedan ${money(l.left)}`}</small>` : ''; };

function open() {
  document.querySelectorAll('#limForm [aria-invalid]').forEach(clearBad);
  $('limRows').innerHTML = refs().map((r, i) => {
    const l = find(r), n = E().usual(r);
    return `<label>${esc(r.name || r.cat)}<input id="l${i}" inputmode="decimal" autocomplete="off" placeholder="Sin límite" value="${l ? fmtIn(l.amount) : ''}">${n ? `<span class="dim">Se te van unos ${money(n)}</span>` : ''}</label>`;
  }).join('');
  $('limDlg').showModal();
}
function save(ev) {
  ev.preventDefault();
  const next = {};
  refs().forEach((r, i) => {
    const amount = num($('l' + i).value);
    if (amount) next[find(r)?.id || uid()] = r.debt ? { debt: r.debt, amount } : { cat: r.cat, amount };
  });
  $('limDlg').close();
  app.commit(s => (s.lims = next), 'Límites guardados');
}
