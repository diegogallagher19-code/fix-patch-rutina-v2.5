/* ================== js/services/pwaService.js ==================
   Capa de "app instalable" mejorada:
     - registra el service worker
     - detecta cuando hay una versión nueva instalada y esperando
       (updatefound / reg.waiting) y avisa a la UI (indicador de
       "nueva versión disponible")
     - aplica la actualización a pedido del usuario (postMessage
       SKIP_WAITING) y recarga sola una vez que el nuevo SW toma control
     - revisa periódicamente si hay una versión nueva mientras la app
       sigue abierta
     - expone una limpieza manual de caché ("limpieza inteligente")
       para Ajustes avanzados */

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // revisa cada 60 min con la app abierta

let registration = null;
let updateAvailable = false;
let reloading = false;
const listeners = new Set();

function notify(){ listeners.forEach(cb => { try{ cb(updateAvailable); }catch(e){} }); }

/** Suscribirse a cambios de disponibilidad de actualización. Devuelve
 *  una función para des-suscribirse. */
export function onUpdateAvailable(cb){
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function isSupported(){
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export function isUpdateAvailable(){ return updateAvailable; }

export function registerServiceWorker(){
  if(!isSupported()) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if(reloading) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('sw.js').then(reg => {
    registration = reg;

    // Ya había un SW nuevo esperando (se instaló mientras la app estaba cerrada)
    if(reg.waiting && navigator.serviceWorker.controller){
      updateAvailable = true;
      notify();
    }

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if(!installing) return;
      installing.addEventListener('statechange', () => {
        if(installing.state === 'installed' && navigator.serviceWorker.controller){
          updateAvailable = true;
          notify();
        }
      });
    });

    setInterval(() => { reg.update().catch(()=>{}); }, CHECK_INTERVAL_MS);
    // También revisa apenas la pestaña vuelve a estar visible
    document.addEventListener('visibilitychange', () => {
      if(document.visibilityState === 'visible') reg.update().catch(()=>{});
    });
    // Y una vez más, poco después de registrar, por si ya había una
    // versión nueva publicada mientras la app estaba cerrada.
    setTimeout(() => { reg.update().catch(()=>{}); }, 4000);
  }).catch(()=>{});
}

/** Aplica la actualización pendiente: le dice al SW nuevo que tome
 *  control ya (skipWaiting) — el listener de controllerchange de
 *  arriba se encarga de recargar la página. */
export function applyUpdate(){
  if(!registration || !registration.waiting) return false;
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

/** Fuerza una revisión manual (botón "Buscar actualizaciones"). */
export async function checkForUpdate(){
  if(!registration) return false;
  try{ await registration.update(); return true; }catch(e){ return false; }
}

/** Limpieza inteligente de caché: borra todo lo cacheado por el SW y
 *  fuerza una relectura de assets frescos. No borra los datos del
 *  usuario (esos viven en storageService/IndexedDB, no en Cache API). */
export async function clearCache(){
  if(!('caches' in window)) return { ok:false, cleared:0 };
  const keys = await caches.keys();
  await Promise.all(keys.map(k => caches.delete(k)));
  if(registration) await registration.update().catch(()=>{});
  return { ok:true, cleared: keys.length };
}

/** Versión reportada por el service worker activo (para mostrarla en
 *  Ajustes avanzados). Usa MessageChannel para preguntarle al SW. */
export function getVersion(){
  return new Promise(resolve => {
    if(!isSupported() || !navigator.serviceWorker.controller){ resolve(null); return; }
    const channel = new MessageChannel();
    const timeout = setTimeout(() => resolve(null), 1200);
    channel.port1.onmessage = (e) => { clearTimeout(timeout); resolve(e.data?.version || null); };
    navigator.serviceWorker.controller.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}
