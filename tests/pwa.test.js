import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build, files } from '../tools/sw.js';
import { calendarUrl } from '../js/calendar.js';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');

test('sw.js está al día (si falla: npm run sw)', () => assert.equal(read('sw.js').replace(/\r/g, ''), build()));

test('todo lo que usa la app existe y queda guardado sin conexión', () => {
  const list = files(), html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).concat(JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  for (const f of list.filter(f => f.startsWith('js/'))) for (const m of read(f).matchAll(/from '\.\/([^']+)'/g)) refs.push('js/' + m[1]);
  for (const m of read('css/app.css').matchAll(/url\(["']?([\w.-]+)["']?\)/g)) refs.push('css/' + m[1]);
  for (const r of refs) { assert.ok(list.includes(r), r); assert.ok(existsSync(new URL(r, root)), r); }
});

test('nada se carga de internet ni depende de Claude', () => {
  for (const f of files().filter(f => /\.(html|js|css)$/.test(f))) {
    assert.doesNotMatch(read(f), /window\.claude|self\.claude|fonts\.googleapis/, f);
    assert.doesNotMatch(read(f), /(src|href)="https?:|@import|url\(["']?https?:/, f);
  }
});

test('cada id que usa el código existe en la página, sin repetirse', () => {
  const html = read('index.html'), ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of files().filter(f => f.startsWith('js/'))) for (const m of read(f).matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(m[1]), `${f}: ${m[1]}`);
});

test('avisos de Google Calendar', () => {
  const c = { d1: 15, d2: 28 }, u = (f, b) => decodeURIComponent(calendarUrl({ name: 'Luz', ...f }, c, '2026-12-24', b));
  assert.match(u({ freq: 'mensual', day: 2 }, 3), /20261230T080000.*BYMONTHDAY=-2$/);
  assert.match(u({ freq: 'mensual', day: 31 }, 0), /20261231T080000.*BYMONTHDAY=28,29,30,31;BYSETPOS=-1$/);
  assert.match(u({ freq: 'quincenal', to: '2027-10-28' }, 3), /20261225T080000.*BYMONTHDAY=12,25;UNTIL=20271028T235959Z$/);
  assert.equal(u({ freq: 'unico', date: '2026-12-24' }, 0), '');
});
