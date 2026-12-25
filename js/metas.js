// Pantalla de Metas: ahorro por objetivos. Una meta es una simulación hasta tocar "Empezar a ahorrar".
// La plata apartada sigue en la cuenta, pero no cuenta como libre.
import { engine, fmtIn, money, num } from './calc.js';
import { $, bad, clearBad, esc, fd, fdy, plural, uid } from './ui.js';

let app, editT = null, moveT = null, out = false;
const E = () => app.eng(), find = id => E().goals.find(g => g.id === id);

export function init(a) {
  app = a;
  Object.assign(app.actions, {
    newGoal: () => openGoal(), editGoal: ({ id }) => openGoal(find(id)),
    delGoal: () => { const id = editT; $('goalDlg').close(); app.commit(s => drop(s, id), 'Meta eliminada. Su plata vuelve a estar libre'); },
    startGoal: ({ id }) => app.commit(s => (s.metas[id].on = true), 'Listo. El aporte sale en Pagos con cada salario'),
    stopGoal: ({ id }) => app.commit(s => (s.metas[id].on = false), 'Meta en pausa. Ya no afecta tus quincenas'),
    putGoal: ({ id }) => openMove(id, false), takeGoal: ({ id }) => openMove(id, true), buyGoal: ({ id }) => bought(find(id)),
    useEach: ({ n }) => { $('tEach').value = fmtIn(+n); $('tDate').value = ''; draw(); },
  });
  $('goalForm').oninput = e => { if (e.target.id === 'tEach') $('tDate').value = ''; if (e.target.id === 'tDate') fromDate(); draw(); };
  $('goalForm').onsubmit = save;
  $('moveForm').oninput = drawMove;
  $('moveForm').onsubmit = saveMove;
}

export function render() {
  const e = E(), list = [...e.goals].sort((a, b) => !!a.done - !!b.done || a.name.localeCompare(b.name, 'es'));
  $('goalTotal').innerHTML = e.goalTotal > 0 ? `<div class="bill"><h2>Llevás apartado</h2><p class="big">${money(e.goalTotal)}</p></div>` : list.length ? ''
    : '<p style="margin-top:12px">¿Querés comprar algo grande? Poné cuánto vale y la app te simula cuánto apartar y cuándo llegás. Probar no cambia tus quincenas.</p>';
  $('goals').innerHTML = list.map(g => {
    const id = esc(g.id), saved = e.goalSaved(g), left = Math.max(0, g.price - saved), pct = Math.min(100, saved / g.price * 100), rows = e.goalRows.get(g.id);
    if (g.done) return `<article class="debt-card"><div class="row"><h2>${esc(g.name)}</h2><span class="n">Comprada</span></div><div class="row dim"><span>${money(g.price)}, ${fdy(g.done)}</span><button class="link" data-act="editGoal" data-id="${id}">Editar</button></div></article>`;
    const facts = [['Te falta', left && money(left)], ['Por quincena', left && g.each && money(g.each)], ['Llegás el', left && g.each && (rows.length ? fdy(rows.at(-1).date) : '')]].filter(x => x[1]);
    return `<article class="debt-card"><div class="row"><h2>${esc(g.name)}</h2><span class="n">${money(g.price)}</span></div>
<div class="bar meta" aria-hidden="true"><i style="width:${pct}%"></i></div>
<div class="row dim"><span>${Math.floor(pct)} % apartado</span><span>${money(saved)}</span></div>
${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
${left && g.each ? (g.on ? '<p class="dim" style="margin-top:12px">Ahorrando: el aporte cuenta en tus quincenas.</p>' : `<p class="dim" style="margin-top:12px">Es una simulación. No afecta tus pagos ni tu plata libre.</p><button class="btn sec wide" style="margin-top:12px" data-act="startGoal" data-id="${id}">Empezar a ahorrar</button>`) : ''}
${left ? '' : `<p style="margin-top:12px"><b>Ya llegaste.</b></p><button class="btn wide" style="margin-top:12px" data-act="buyGoal" data-id="${id}">Ya la compré</button>`}
<div class="acts">${left ? `<button class="link" data-act="putGoal" data-id="${id}">Apartar</button>` : ''}${saved > 0 ? `<button class="link" data-act="takeGoal" data-id="${id}">Sacar</button>` : ''}${g.on && left ? `<button class="link" data-act="stopGoal" data-id="${id}">Pausar</button>` : ''}<button class="link" data-act="editGoal" data-id="${id}">Editar</button></div></article>`;
  }).join('');
}

// Quita la meta y sus apartados, para que esa plata vuelva a estar libre
function drop(s, id) {
  delete s.metas[id];
  for (const k in s.aho) if (s.aho[k].meta === id) delete s.aho[k];
  for (const k in s.paid) if (s.paid[k].meta === id) delete s.paid[k];
}

// ---------- Formulario ----------
function openGoal(g) {
  editT = g?.id || null;
  $('goalForm').reset();
  document.querySelectorAll('#goalForm [aria-invalid]').forEach(clearBad);
  $('tTitle').textContent = g ? 'Editar meta' : 'Nueva meta';
  $('tName').value = g?.name || ''; $('tPrice').value = g ? fmtIn(g.price) : ''; $('tEach').value = g?.each ? fmtIn(g.each) : '';
  $('tHaveL').hidden = !!g; $('tDel').hidden = !g; $('tDate').min = E().next.start;
  draw();
  $('goalDlg').showModal();
}
const read = () => {
  const price = num($('tPrice').value) * ($('tCur').value === 'USD' ? E().c.rate : 1);
  return { name: $('tName').value.trim(), price, each: num($('tEach').value), have: editT ? E().goalSaved(find(editT)) : num($('tHave').value) };
};
// Con una fecha, calcula cuánto apartar en cada salario
function fromDate() {
  const e = E(), { price, have } = read(), date = $('tDate').value;
  const n = date ? e.paydays(e.next.nom, date) : 0;
  $('tEach').value = n && price > have ? fmtIn(Math.ceil((price - have) / n / 100) * 100) : '';
}
// Copia de los datos con la meta puesta, para ver el efecto sin guardar
function preview(v) {
  const e = E(), s = structuredClone(app.state()), id = editT || 'prueba';
  s.metas[id] = { created: e.today, ...s.metas[id], name: v.name || 'Meta', price: v.price, each: v.each, on: true };
  if (!editT && v.have) s.aho.prueba = { meta: id, amount: v.have, date: e.today, at: Date.now() };
  const x = engine(s, e.today);
  return { x, rows: x.goalRows.get(id), after: x.project(3) };
}
function draw() {
  const v = read(), e = E();
  if (!v.price) { $('tOut').innerHTML = '<p class="dim">Escribí cuánto vale para ver cuánto podés apartar.</p>'; return; }
  if (v.price <= v.have) { $('tOut').innerHTML = '<p><b>Con lo que tenés ya llegás.</b></p>'; return; }
  // Lo más que aguantan las próximas 3 quincenas, sin bajar del colchón
  const base = preview({ ...v, each: 0 }).after, room = Math.min(...base.slice(1).map((r, i) => (r.free - e.c.cushion) / (i + 1)));
  const max = Math.min(v.price - v.have, Math.floor(room / 1000) * 1000);
  // Sin gasto diario, cualquier recomendación sería demasiado optimista
  const tip = !e.daily ? '<p class="dim">Para recomendarte un monto necesito tu gasto diario. Ponelo en ¿Me alcanza?</p>' : max >= 1000 ? `<p>Según tus próximas quincenas, podés apartar hasta <b>${money(max)}</b> por salario. <button type="button" class="link" data-act="useEach" data-n="${max}">Usar ese monto</button></p>` : '<p class="warn">Tus próximas 3 quincenas no dejan espacio para apartar. Podés guardar la meta y empezar después.</p>';
  let plan = '';
  if (v.each) {
    const { rows, after } = preview(v), low = after.slice(1).reduce((a, b) => (b.free < a.free ? b : a));
    plan = `<p><b>${rows.length ? `Llegás el ${fdy(rows.at(-1).date)}, en ${plural(rows.length, 'salario', 'salarios')}.` : 'Con ese monto tardarías más de 20 años.'}</b></p>`
      + (Math.round(low.free) < 0 ? `<p class="warn">Te faltarían ${money(-low.free)} en la quincena del ${fd(low.p.start)}.</p>` : '');
  }
  $('tOut').innerHTML = plan + tip;
}
function save(ev) {
  ev.preventDefault();
  const v = read(), id = editT || uid();
  if (!v.name) return bad('tName', 'Escribí qué querés comprar');
  if (!v.price) return bad('tPrice', 'Escribí cuánto vale');
  app.commit(s => {
    s.metas[id] = { created: E().today, ...s.metas[id], name: v.name, price: v.price, each: v.each };
    if (!editT && v.have) s.aho[uid()] = { meta: id, amount: v.have, date: E().today, at: Date.now() };
  }, editT ? 'Meta guardada' : 'Simulación guardada');
  $('goalDlg').close();
  app.go('metas');
}

// ---------- Apartar, sacar y comprar ----------
function openMove(id, take) {
  moveT = id; out = take;
  $('moveForm').reset();
  document.querySelectorAll('#moveForm [aria-invalid]').forEach(clearBad);
  $('xTitle').textContent = `${take ? 'Sacar de' : 'Apartar para'} ${find(id).name}`;
  $('xDo').textContent = take ? 'Sacar' : 'Apartar';
  drawMove();
  $('moveDlg').showModal();
}
function drawMove() {
  const n = num($('xAmt').value), e = E(), free = e.now.free + (out ? n : -n);
  $('xOut').innerHTML = !n ? `<p class="dim">${out ? `Tenés ${money(e.goalSaved(find(moveT)))} apartados.` : 'La plata sigue en tu cuenta, pero deja de contar como libre.'}</p>`
    : `<p class="${Math.round(free) < 0 ? 'warn' : 'dim'}">${Math.round(free) < 0 ? `Te faltarían ${money(-free)} esta quincena.` : `Te quedarían ${money(free)} libres esta quincena.`}</p>`;
}
function saveMove(ev) {
  ev.preventDefault();
  const n = num($('xAmt').value), g = find(moveT), saved = E().goalSaved(g), id = moveT, sign = out ? -1 : 1;
  if (!n) return bad('xAmt', 'Escribí un monto mayor que cero');
  if (out && n > saved + 0.01) return bad('xAmt', `Solo tenés ${money(saved)} apartados`);
  $('moveDlg').close();
  app.commit(s => (s.aho[uid()] = { meta: id, amount: sign * n, date: E().today, at: Date.now() }), out ? 'Esa plata vuelve a estar libre' : 'Plata apartada');
}
// La compra sale de la cuenta y lo apartado se libera
function bought(g) {
  app.commit(s => {
    s.metas[g.id].done = E().today;
    s.moves[uid()] = { kind: 'gasto', amount: g.price, cat: 'Otros', note: g.name, date: E().today, at: Date.now(), once: true };
  }, 'Compra registrada');
}
