// Enlaces para crear avisos que se repiten en Google Calendar.
import { D, add, at } from './calc.js';

// f: { name, freq, day, month, date, from, to }. Devuelve '' si ya no hay fechas futuras
export function calendarUrl(f, c, hoy, back) {
  const one = f.freq === 'unico', y = D(hoy).getFullYear(), m = D(hoy).getMonth(), dates = [];
  const inSpan = d => (!f.from || d >= f.from) && (!f.to || d <= f.to);
  if (one) dates.push(f.date);
  else for (let i = 0; i < 26; i++) for (const day of f.freq === 'quincenal' ? [c.d1, c.d2] : [f.day]) {
    const d = at(y, m + i, day);
    if (f.freq === 'anual' ? D(d).getMonth() === f.month : inSpan(d)) dates.push(d);
  }
  const first = dates.sort().map(x => add(x, -back)).find(x => x > hoy);
  if (!first) return '';
  const s = first.replace(/-/g, '');
  const byDay = n => {
    const b = n - back;
    return b <= 0 ? String(b - 1) : b > 28 ? Array.from({ length: b - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1' : String(b);
  };
  const rule = f.freq === 'anual' ? 'FREQ=YEARLY' : 'FREQ=MONTHLY;BYMONTHDAY=' + (f.freq === 'quincenal' ? [c.d1, c.d2].map(n => (n - back <= 0 ? n - back - 1 : n - back)).join(',') : byDay(f.day));
  const until = f.to && f.freq !== 'anual' ? `;UNTIL=${f.to.replace(/-/g, '')}T235959Z` : '';
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent((back ? `En ${back} días vence: ` : 'Pagar hoy: ') + f.name)
    + `&dates=${s}T080000/${s}T081500` + (one ? '' : '&recur=' + encodeURIComponent('RRULE:' + rule + until));
}
