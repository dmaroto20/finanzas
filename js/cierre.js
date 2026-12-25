// Revisión de quincena: saldo real, pagos sin marcar, fiado y gastos que faltaron, en una sola hoja.
// Es opcional: la quincena cambia sola aunque nadie la haga.
import { money, num, review } from './calc.js';
import { $, bad, cash, clearBad, esc, fd } from './ui.js';

let app, rows = 0;
const E = () => app.eng(), tabs = () => E().debts.filter(d => d.kind === 'fiado');

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    review: open, moreSpent: () => addSpent().querySelector('input').focus(),
    skipReview: () => { const nom = E().cur.nom; app.commit(s => (s.cfg.main.closed = nom), 'Podés revisar cuando querás, desde Inicio'); },
  });
  $('revForm').oninput = draw;
  $('revForm').onsubmit = save;
}

export function render() {
  const due = E().reviewDue;
  $('review').hidden = !due;
  $('review').innerHTML = due ? `<h2 style="margin:0">¿Tus cuentas están al día?</h2><p>Un minuto por quincena: tu saldo real, lo que debés y algún gasto que faltó.</p>
<div class="acts"><button class="link" data-act="review">Revisar ahora</button><button class="link" data-act="skipReview">Esta vez no</button></div>` : '';
}

function open() {
  const e = E(), due = e.now.occs.filter(o => !e.isPaid(o) && !o.g && o.d?.kind !== 'fiado' && o.date <= e.today);
  $('revForm').reset();
  document.querySelectorAll('#revForm [aria-invalid]').forEach(clearBad);
  $('rInL').hidden = e.cur.start !== e.today;
  $('rPaid').hidden = !due.length;
  $('rPaid').innerHTML = `<legend>¿Ya pagaste alguno de estos?</legend>${due.map(o => `<label class="check"><input type="checkbox" data-key="${esc(o.key)}"><span>${esc(o.name)}, ${money(o.amount)}<span class="dim until">${fd(o.date)}</span></span></label>`).join('')}`;
  $('rOwe').hidden = !tabs().length;
  $('rOwe').innerHTML = tabs().map((d, i) => `<label>¿Cuánto debés en ${esc(d.name)}?<input id="rO${i}" data-debt="${esc(d.id)}" inputmode="decimal" autocomplete="off"><span class="dim">La app tiene ${cash(d.cur, e.debtBal(d))}. Si está bien, dejalo vacío.</span></label>`).join('');
  $('rSpent').replaceChildren();
  addSpent();
  draw();
  $('revDlg').showModal();
}

// Una fila por gasto: monto, categoría y, si la categoría lo guarda, a quién
function addSpent() {
  const i = rows++, box = document.createElement('div');
  box.className = 'stack';
  box.style.margin = 0;
  box.innerHTML = `<div class="two"><label>Monto<input id="rS${i}" inputmode="decimal" autocomplete="off"></label><label>Categoría<select>${app.catNames().map(n => `<option>${esc(n)}</option>`).join('')}</select></label></div><label>¿A quién le compraste?<input id="rW${i}" autocomplete="off" maxlength="40" list="whoList"></label>`;
  $('rSpent').append(box);
  whoSync(box);
  return box;
}
const whoSync = box => (box.lastElementChild.hidden = !app.asksWho(box.querySelector('select').value));

function read() {
  const typed = $('rAmt').value.trim();
  return {
    amount: typed ? num(typed) * (/^[-−]/.test(typed) ? -1 : 1) : null, salIn: $('rInL').hidden || $('rIn').checked,
    paid: [...$('rPaid').querySelectorAll(':checked')].map(x => x.dataset.key),
    // Vacío significa que está bien; un cero escrito significa que ya no debe nada
    owes: Object.fromEntries([...$('rOwe').querySelectorAll('input')].filter(x => x.value.trim()).map(x => [x.dataset.debt, num(x.value)])),
    spent: [...$('rSpent').children].map(b => ({ amount: num(b.querySelector('input').value), cat: b.querySelector('select').value, who: b.lastElementChild.hidden ? '' : app.person(b.lastElementChild.querySelector('input').value) })).filter(x => x.amount),
  };
}

function draw() {
  for (const b of $('rSpent').children) whoSync(b);
  const v = read(), r = review(app.state(), E().today, v, Date.now()), free = r.e.now.free, short = Math.round(free) < 0;
  $('rHint').textContent = `La app calcula ${money(r.expected)}. Si está bien, dejalo vacío.`;
  const gap = v.amount == null || Math.abs(r.gap) < 1 ? '' : r.logged ? `Faltan ${money(r.gap)} sin explicar. Se anotan en Otros como “Sin anotar”.`
    : r.gap > 0 ? `La app tenía ${money(r.gap)} de más. Se corrige.` : `Tenés ${money(-r.gap)} más de lo calculado y se corrige. Si fue un ingreso extra, cancelá y anotalo primero.`;
  $('rOut').innerHTML = `${gap ? `<p>${gap}</p>` : ''}<p class="${short ? 'warn' : ''}"><b>${short ? `Te faltan ${money(-free)} esta quincena.` : `Te quedan libres ${money(free)} esta quincena.`}</b></p>`;
}

function save(ev) {
  ev.preventDefault();
  for (const b of $('rSpent').children) {
    const [amt, who] = b.querySelectorAll('input');
    if (num(amt.value) && !b.lastElementChild.hidden && !who.value.trim()) return bad(who.id, 'Escribí a quién');
  }
  const { s: next } = review(app.state(), E().today, read(), Date.now());
  $('revDlg').close();
  app.commit(s => Object.assign(s, next), 'Tus cuentas están al día');
}
