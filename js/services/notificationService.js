/* ================== js/services/notificationService.js ==================
   Servicio independiente de notificaciones.

   Toda la app debe pasar SIEMPRE por aquí en lugar de llamar a
   `new Notification(...)` directamente, por ejemplo:

     Muay Thai
       ↓
     notificationService.scheduleNotification(...)   ✅

   en vez de:

     Muay Thai
       ↓
     new Notification(...)                            ❌

   API pública:
     requestPermission()       → pide permiso al navegador
     hasPermission()           → true/false
     isSupported()             → true/false
     scheduleNotification(e)   → agenda una notificación (recurrente o única)
     cancelNotification(id)    → cancela una notificación agendada
     cancelAll(category?)      → cancela todas (o solo las de una categoría)
     showInstantNotification() → dispara una notificación ahora mismo
     listScheduled(category?)  → devuelve lo agendado
     startScheduler()/stopScheduler() → corre el loop que revisa la hora

   Categorías sugeridas: 'rutina' | 'comidas' | 'entrenamiento' | 'personalizada'
*/

import * as storage from './storageService.js';
import { uid, todayISO, todayDayName } from '../config.js';
import { state } from '../state.js';
import { playSound, vibrate } from '../utils/feedback.js';
import * as progressService from './progressService.js';

const SCHED_KEY = 'mi_rutina_notif_scheduled';
const FIRED_KEY = 'mi_rutina_notif_fired';
const CHECK_INTERVAL_MS = 30000;

const CATEGORY_META = {
  rutina:        { title: 'Mi Rutina', icon: '✅' },
  comidas:       { title: '🍽 Hora de comer', icon: '🍽' },
  entrenamiento: { title: '🥊 Entrenamiento', icon: '🥊' },
  personalizada: { title: 'Mi Rutina', icon: '🔔' },
};

let scheduled = storage.getJSON(SCHED_KEY, []);
let firedToday = storage.getJSON(FIRED_KEY, {});
let checkTimer = null;
const listeners = new Set();

function persistScheduled(){ storage.setJSON(SCHED_KEY, scheduled); }
function persistFired(){ storage.setJSON(FIRED_KEY, firedToday); }
function notifyListeners(){ listeners.forEach(cb => { try{ cb(); }catch(e){} }); }

/** Este módulo lee `scheduled`/`firedToday` de storageService apenas se
 *  importa, pero storageService recién termina de hidratarse desde
 *  IndexedDB un poco más tarde (ver storage.ready() en app.js). Por eso
 *  hay que llamar a esto una vez que storage.ready() resuelva, para
 *  releer lo que sí quedó guardado. alarmService.syncFromState() de
 *  todas formas reconstruye `scheduled` a partir del estado actual, así
 *  que lo único que esto rescata es `firedToday` (evita notificaciones
 *  duplicadas el mismo día tras recargar la app). */
export function reload(){
  scheduled = storage.getJSON(SCHED_KEY, []);
  firedToday = storage.getJSON(FIRED_KEY, {});
}

/* ---------- permisos ---------- */

export function isSupported(){
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function hasPermission(){
  return isSupported() && Notification.permission === 'granted';
}

export async function requestPermission(){
  if(!isSupported()) return 'unsupported';
  if(Notification.permission === 'granted') return 'granted';
  if(Notification.permission === 'denied') return 'denied';
  try{
    const perm = await Notification.requestPermission();
    notifyListeners();
    return perm;
  }catch(e){
    return 'denied';
  }
}

export function onChange(cb){
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/* ---------- agendar / cancelar ----------
   entry = {
     id            string opcional (se genera si falta)
     category      'rutina' | 'comidas' | 'entrenamiento' | 'personalizada'
     title         string (opcional, se infiere de la categoría si falta)
     body          string a mostrar
     time          'HH:MM' hora disparo (ya con el offset aplicado)
     days          array de nombres de día ['Lunes', ...] — vacío/omitido = todos los días
     date          'YYYY-MM-DD' opcional, para notificación de una sola vez
     meta          objeto libre para guardar referencias (ej: id del item de agenda)
   }
*/
export function scheduleNotification(entry){
  if(!entry || !entry.time) return null;
  const id = entry.id || uid();
  const item = {
    id,
    category: entry.category || 'personalizada',
    title: entry.title || (CATEGORY_META[entry.category]?.title) || 'Mi Rutina',
    body: entry.body || '',
    time: entry.time,
    days: entry.days && entry.days.length ? entry.days : null,
    date: entry.date || null,
    meta: entry.meta || null,
  };
  scheduled = scheduled.filter(s => s.id !== id);
  scheduled.push(item);
  persistScheduled();
  return id;
}

export function cancelNotification(id){
  const before = scheduled.length;
  scheduled = scheduled.filter(s => s.id !== id);
  persistScheduled();
  return scheduled.length !== before;
}

export function cancelAll(category){
  if(category){
    scheduled = scheduled.filter(s => s.category !== category);
  } else {
    scheduled = [];
  }
  persistScheduled();
}

export function listScheduled(category){
  return category ? scheduled.filter(s => s.category === category) : scheduled.slice();
}

/* ---------- horario "no molestar" ---------- */

/** true si la hora actual cae dentro del rango silencioso configurado
 *  en Ajustes avanzados. Soporta rangos que cruzan medianoche
 *  (ej: 23:00 → 07:00). */
export function isQuietHourNow(){
  const { quietStart, quietEnd } = state.settings || {};
  if(!quietStart || !quietEnd) return false;
  const now = new Date();
  const cur = now.getHours()*60 + now.getMinutes();
  const [sh,sm] = quietStart.split(':').map(Number);
  const [eh,em] = quietEnd.split(':').map(Number);
  const start = sh*60+sm, end = eh*60+em;
  if(start === end) return false;
  return start < end ? (cur >= start && cur < end) : (cur >= start || cur < end);
}

/* ---------- disparo inmediato ---------- */

export function showInstantNotification(title, body, opts = {}){
  if(!hasPermission()) return false;
  if(opts.respectQuietHours && isQuietHourNow()) return false;
  const payload = {
    body: body || '',
    icon: opts.icon || 'icons/icon-192.png',
    tag: opts.tag || undefined,
  };
  if(navigator.serviceWorker && navigator.serviceWorker.ready){
    navigator.serviceWorker.ready
      .then(reg => reg.showNotification(title, payload))
      .catch(() => { try{ new Notification(title, payload); }catch(e){} });
  } else {
    try{ new Notification(title, payload); }catch(e){}
  }
  const s = state.settings || {};
  if(opts.sound !== false) playSound('notify', s.sound !== false);
  if(opts.vibrate !== false) vibrate(20, s.vibration !== false);
  return true;
}

/* ---------- loop que revisa la hora ---------- */

export function startScheduler(){
  if(checkTimer) return;
  checkSchedule();
  checkTimer = setInterval(checkSchedule, CHECK_INTERVAL_MS);
}

export function stopScheduler(){
  if(checkTimer){ clearInterval(checkTimer); checkTimer = null; }
}

function checkSchedule(){
  if(!hasPermission()) return;
  const now = new Date();
  const nowStr = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
  const today = todayDayName();
  const iso = todayISO();
  firedToday[iso] = firedToday[iso] || [];

  const due = scheduled.filter(s => {
    if(s.time !== nowStr) return false;
    if(s.date) return s.date === iso;
    if(s.days) return s.days.includes(today);
    return true;
  });

  due.forEach(item => {
    if(firedToday[iso].includes(item.id)) return;
    fire(item);
    firedToday[iso].push(item.id);
    if(item.date){ scheduled = scheduled.filter(s => s.id !== item.id); }
  });

  // limpia el historial de días anteriores
  Object.keys(firedToday).forEach(k => { if(k !== iso) delete firedToday[k]; });
  persistFired();
  persistScheduled();
}

function fire(item){
  const meta = CATEGORY_META[item.category] || CATEGORY_META.personalizada;
  let body = item.body;
  if(item.id === 'resumen-diario'){
    const today = state.schedule.filter(s => s.dias.includes(todayDayName()));
    const done = (state.completed[todayISO()] || []).length;
    const pct = today.length ? Math.round(done/today.length*100) : 0;
    const streak = progressService.computeStreak(state);
    body = `Hoy cumpliste ${pct}% de tu rutina (${done}/${today.length}). Racha actual: ${streak} días.`;
  }
  showInstantNotification(item.title || meta.title, body, { tag: item.id, respectQuietHours: true });
}

/* ---------- arranque automático si ya había permiso ---------- */
export function resumeIfGranted(){
  if(hasPermission()) startScheduler();
}
