// Pantalla "¿Me alcanza?": cómo quedan esta quincena y las 3 siguientes si comprás algo.
import { add, fmtIn, money, num } from './calc.js';
import { $, fd, plural, uid } from './ui.js';

let app;
const E = () => app.eng();

export function init(a) {
  app = a;
  Object.assign(app.actions, { buy: register, buyWhen: ({ date }) => { $('aDate').value = date; draw(); $('aOut').scrollIntoView({ block: 'nearest' }); } });
  $('buyForm').oninput = draw;
  $('buyForm').onsubmit = e => { e.preventDefault(); document.activeElement?.blur(); draw(); };
  // Los supuestos se recuerdan para la próxima vez
  $('aDaily').onchange = () => app.commit(s => (s.cfg.main = { ...s.cfg.main, daily: $('aDaily').value.trim() ? num($('aDaily').value) : '' }), null);
  $('aCushion').onchange = () => app.commit(s => (s.cfg.main = { ...s.cfg.main, cushion: num($('aCushion').value) }), null);
}

// Al entrar o cuando cambian los datos
export function render() {
  const e = E();
  if (document.activeElement !== $('aDaily')) $('aDaily').value = e.daily && !e.daily.auto ? fmtIn(e.daily.value) : '';
  if (document.activeElement !== $('aCushion')) $('aCushion').value = e.c.cushion ? fmtIn(e.c.cushion) : '';
  $('aDaily').placeholder = e.daily?.auto ? `Tu promedio: ${money(e.daily.value)}` : 'Comida, transporte…';
  $('aDate').min = e.today;
  draw();
}

function read() {
  const e = E(), many = $('aHow').value === 'cuotas', typed = $('aDaily').value.trim();
  return {
    amount: num($('aAmt').value) * ($('aCur').value === 'USD' ? e.c.rate : 1), date: $('aDate').value || e.today, n: many ? Math.floor(num($('aN').value)) : 1, many,
    day: typed ? num(typed) : e.daily?.auto ? e.daily.value : null,
  };
}

function draw() {
  const e = E(), b = read(), end = e.P[e.i0 + 3].end;
  $('aNL').hidden = !b.many;
  const msg = !e.c || !app.state().cfg.main ? 'Primero poné tu salario en Ajustes.' : !b.amount ? 'Escribí cuánto cuesta para ver cómo quedan tus quincenas.'
    : b.day == null ? 'Escribí abajo tu gasto diario. Sin eso, casi todo parecería alcanzar.' : b.many && (b.n < 2 || b.n > 60) ? 'Escribí entre 2 y 60 cuotas.'
    : b.date < e.today ? 'Elegí hoy o una fecha futura.' : b.date >= end ? `Elegí una fecha antes del ${fd(end)}.` : '';
  $('aDo').hidden = !!msg;
  if (msg) { $('aOut').innerHTML = `<p class="dim">${msg}</p>`; return; }
  const r = e.afford(b, b.day), worst = r.after.reduce((x, y) => (y.free < x.free ? y : x));
  const name = i => (i ? `Del ${fd(r.base[i].p.start)}` : 'Esta quincena');
  const title = { si: 'Sí te alcanza', justo: 'Te alcanza justo', no: 'No te alcanza' }[r.verdict];
  const when = r.after.indexOf(worst) ? `en la quincena del ${fd(worst.p.start)}` : 'esta quincena';
  const why = r.verdict === 'no' ? (r.wasNegative ? `Ya ibas a quedar corto sin comprar nada. Con esta compra, en tu peor quincena te faltarían ${money(-worst.free)}.` : `Te faltarían ${money(-worst.free)} ${when}.`)
    : r.verdict === 'justo' ? `Tu punto más bajo sería ${money(worst.free)} ${when}, menos que tu colchón de ${money(e.c.cushion)}.` : `Tu punto más bajo sería ${money(worst.free)} ${when}.`;
  $('aOut').innerHTML = `<div class="bill ${{ si: 'verde', justo: 'amarillo', no: 'rojo' }[r.verdict]}"><h2 class="big" style="font-size:28px">${title}</h2><p>${why}</p></div>
<table><caption class="dim">Lo que te quedaría libre al cerrar cada quincena</caption><thead><tr><th scope="col">Quincena</th><th scope="col">Sin compra</th><th scope="col">Con compra</th></tr></thead><tbody>${r.base.map((x, i) => `<tr class="${Math.round(r.after[i].free) < 0 ? 'neg' : ''}"><th scope="row">${name(i)}<span class="dim until">hasta el ${fd(add(x.p.end, -1))}</span></th><td>${money(x.free)}</td><td><b>${money(r.after[i].free)}</b></td></tr>`).join('')}</tbody></table>
${b.many ? `<p>${b.n} cuotas de ${money(b.amount / b.n)} al mes, sin intereses.${r.beyond ? ` ${plural(r.beyond, 'cuota queda', 'cuotas quedan')} después de estas quincenas.` : ''}</p>` : ''}
${r.next ? `<p>Si esperás al ${fd(r.next)}, sí te alcanza. <button type="button" class="link" data-act="buyWhen" data-date="${r.next}">Probar esa fecha</button></p>` : r.verdict === 'no' ? '<p class="dim">En las próximas 3 quincenas no aparece una fecha en que alcance.</p>' : ''}
<p class="dim">Cuenta tus gastos fijos, deudas, ahorro y ${money(b.day)} por día${$('aDaily').value.trim() ? '' : ', tu promedio reciente'}.</p>`;
  $('aDo').textContent = b.many ? 'Agregar las cuotas a Pagos' : b.date > e.today ? 'Anotar esta compra' : 'Ya la compré, registrar';
}

function register() {
  const e = E(), b = read(), note = $('aName').value.trim(), parts = e.installments(b);
  if (!b.amount) return;
  if (b.many) app.commit(s => (s.fixed[uid()] = { name: note || 'Compra en cuotas', amount: b.amount / b.n, cur: 'CRC', freq: 'mensual', day: +b.date.slice(8), month: 0, date: '', from: b.date, to: parts.at(-1).date, created: e.today }), 'Cuotas agregadas a Pagos');
  else app.commit(s => (s.moves[uid()] = { kind: 'gasto', amount: b.amount, cat: 'Otros', note: note || 'Compra', date: b.date, at: Date.now(), once: true }), 'Compra registrada');
  $('aAmt').value = $('aName').value = $('aDate').value = '';
  draw();
  app.go(b.many ? 'pagos' : 'inicio');
}
