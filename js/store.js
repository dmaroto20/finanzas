// Datos en el teléfono (IndexedDB). Claves: state, prev (copia antes de importar), meta.
const open = new Promise((ok, no) => {
  const r = indexedDB.open('mis-finanzas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
  r.onerror = () => no(r.error);
});
open.catch(() => {}); // el error se muestra al leer

export async function get(key) {
  const db = await open;
  return new Promise((ok, no) => {
    const r = db.transaction('kv').objectStore('kv').get(key);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}

// Guarda todo o nada; undefined borra la clave
export async function set(entries) {
  const db = await open;
  return new Promise((ok, no) => {
    const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
    for (const [k, v] of Object.entries(entries)) v === undefined ? s.delete(k) : s.put(v, k);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error);
  });
}

// Pide a Android que no borre los datos si falta espacio
export const persist = async () => { try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; } };
