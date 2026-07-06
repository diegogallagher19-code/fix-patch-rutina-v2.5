/* ================== js/services/storageService.js ==================
   Capa única de almacenamiento local. TODO lo demás (state.js,
   notificationService.js, etc.) lee y escribe SIEMPRE a través de este
   módulo — nunca habla directo con IndexedDB / localStorage.

   Por dentro usa IndexedDB (más espacio, no bloquea el hilo principal,
   accesible desde el Service Worker más adelante) con:
     - una caché en memoria para poder seguir ofreciendo una API
       SINCRÓNICA (getItem/setItem/getJSON/setJSON) idéntica a la que
       ya usaba el resto de la app con localStorage, así nada de afuera
       tuvo que cambiar.
     - migración automática y de una sola vez de lo que ya hubiera en
       localStorage, para no perder los datos de quienes ya usaban la app.
     - un fallback a localStorage (o memoria pura) si el navegador no
       soporta IndexedDB o lo bloquea (ej. modo privado en algunos
       navegadores).

   API pública:
     ready()                    → Promise. Hay que esperarla UNA vez al
                                   arrancar la app, antes de leer/escribir
                                   nada (ver initState() en state.js).
     getItem(key) / setItem(key, val) / removeItem(key)
     getJSON(key, fallback) / setJSON(key, value)
     exportBackupObject()       → snapshot crudo de TODO lo guardado
     importBackupObject(raw)    → restaura ese snapshot tal cual
*/

const DB_NAME = 'mi_rutina_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const MIGRATION_FLAG = '__mi_rutina_idb_migrated_v1';

const idbAvailable = typeof indexedDB !== 'undefined';

let cache = {};        // espejo en memoria de todo lo guardado (lectura instantánea)
let memoryStore = {};  // último recurso si ni IndexedDB ni localStorage funcionan
let db = null;
let readyPromise = null;

/* ---------------- IndexedDB, envuelto en promesas ---------------- */

function openDB(){
  return new Promise((resolve) => {
    if(!idbAvailable){ resolve(null); return; }
    try{
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const _db = req.result;
        if(!_db.objectStoreNames.contains(STORE_NAME)){
          _db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    }catch(e){ resolve(null); }
  });
}

function idbGetAll(){
  return new Promise((resolve) => {
    if(!db){ resolve([]); return; }
    try{
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    }catch(e){ resolve([]); }
  });
}

function idbPut(key, value){
  return new Promise((resolve) => {
    if(!db){ resolve(false); return; }
    try{
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ key, value });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    }catch(e){ resolve(false); }
  });
}

function idbDelete(key){
  return new Promise((resolve) => {
    if(!db){ resolve(false); return; }
    try{
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    }catch(e){ resolve(false); }
  });
}

/* ---------------- migración automática desde localStorage ---------------- */

async function migrateFromLocalStorage(){
  let alreadyDone = false;
  try{ alreadyDone = localStorage.getItem(MIGRATION_FLAG) === '1'; }catch(e){ /* localStorage bloqueado */ }
  if(alreadyDone) return;
  try{
    const pending = [];
    for(let i=0; i<localStorage.length; i++){
      const key = localStorage.key(i);
      if(!key || key === MIGRATION_FLAG) continue;
      if(key in cache) continue; // ya había algo migrado/guardado en IndexedDB
      const raw = localStorage.getItem(key);
      if(raw === null) continue;
      cache[key] = raw;
      pending.push(idbPut(key, raw));
    }
    await Promise.all(pending);
    localStorage.setItem(MIGRATION_FLAG, '1');
  }catch(e){ /* no hay nada que migrar, seguimos igual */ }
}

/* ---------------- arranque ---------------- */

/** Abre IndexedDB, hidrata la caché en memoria con todo lo guardado y
 *  migra (una sola vez) lo que hubiera en localStorage. Hay que esperar
 *  esta promesa antes de usar el resto de la API. */
export function ready(){
  if(readyPromise) return readyPromise;
  readyPromise = (async () => {
    if(idbAvailable){
      db = await openDB();
      if(db){
        const rows = await idbGetAll();
        rows.forEach(r => { cache[r.key] = r.value; });
      }
    }
    await migrateFromLocalStorage();
    return true;
  })();
  return readyPromise;
}

/* ---------------- API sincrónica (igual a la de antes) ---------------- */

export function getItem(key){
  if(key in cache) return cache[key];
  if(idbAvailable && db) return null; // ya debería estar hidratada por ready()
  try{ return localStorage.getItem(key); }catch(e){ return (key in memoryStore) ? memoryStore[key] : null; }
}

export function setItem(key, val){
  cache[key] = val;
  if(idbAvailable){
    idbPut(key, val);
  } else {
    try{ localStorage.setItem(key, val); }catch(e){ memoryStore[key] = val; }
  }
}

export function removeItem(key){
  delete cache[key];
  if(idbAvailable){
    idbDelete(key);
  } else {
    try{ localStorage.removeItem(key); }catch(e){ delete memoryStore[key]; }
  }
}

export function getJSON(key, fallback){
  const raw = getItem(key);
  if(!raw) return fallback;
  try{ return JSON.parse(raw); }catch(e){ return fallback; }
}

export function setJSON(key, value){
  setItem(key, JSON.stringify(value));
}

/* ---------------- respaldo / restauración ---------------- */

/** Copia cruda de absolutamente todo lo que hay guardado (todas las
 *  claves que usa la app). Sirve para armar un respaldo 100% fiel. */
export function exportBackupObject(){
  const raw = {};
  Object.keys(cache).forEach(k => {
    if(k === MIGRATION_FLAG) return;
    raw[k] = cache[k];
  });
  return raw;
}

/** Restaura un objeto generado por exportBackupObject(): sobrescribe
 *  cada clave tal cual venía en el respaldo. */
export async function importBackupObject(raw){
  if(!raw || typeof raw !== 'object') throw new Error('Archivo de respaldo inválido');
  Object.keys(raw).forEach(key => setItem(key, raw[key]));
  return true;
}
