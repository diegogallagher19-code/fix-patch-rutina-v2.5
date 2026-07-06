/* ================== js/state.js ==================
   Estado central de la app. Todo lo demás (ui/, widgets/, services/)
   lee y escribe a través de este módulo. */
import * as storage from './services/storageService.js';
import * as cloudService from './services/cloudService.js';
import { STORE_KEY, ROUTINE_DEFAULTS, DEFAULT_SETTINGS, uid } from './config.js';

const HISTORY_DAYS = 365; // cuánto historial (tareas cumplidas, gastos) conservamos

/* ================== Migración a "objetos inteligentes" ==================
   Hasta la v4, cada ítem de agenda vivía en UN solo día (day:'Martes',
   string). Si la misma actividad ocurría varias veces por semana (ej.
   Muay Thai lunes/miércoles/viernes) quedaba repartida en 3 objetos
   distintos con el mismo título.

   Desde ahora un ítem es un "objeto inteligente" autosuficiente:
     { id, title, type, time, dias:['Lunes','Miércoles','Viernes'],
       duracion, prioridad, repeticion, recordatorio, objetivo }

   migrateScheduleItem() es IDEMPOTENTE: correrla sobre un ítem que ya
   viene en el formato nuevo no le cambia nada que ya esté seteado, así
   que loadState()/restoreBackup()/replaceState() la pueden aplicar
   siempre sin necesidad de un flag de versión aparte. Los ítems viejos
   con un solo `day` se migran a `dias:[day]` (quedan igual de
   agendados que antes, uno por uno; si el usuario quiere fusionarlos
   en un solo objeto multi-día lo puede editar desde Agenda). */
function migrateScheduleItem(item, settings){
  const dias = Array.isArray(item.dias) ? item.dias : (item.day ? [item.day] : []);
  const defaultRecordatorio = item.type === 'entrenamiento' ? (settings?.reminderLeadMinutes ?? 30) : 0;
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    time: item.time,
    dias,
    duracion: item.duracion ?? 30,
    prioridad: item.prioridad ?? 3,
    repeticion: item.repeticion || 'weekly',
    recordatorio: item.recordatorio ?? defaultRecordatorio,
    objetivo: item.objetivo ?? false,
  };
}

export function migrateSchedule(schedule, settings){
  return (Array.isArray(schedule) ? schedule : []).map(item => migrateScheduleItem(item, settings));
}

export function defaultState(){
  return {
    profile: { name:'', dietText:'', onboarded:false, notifEnabled:false },
    budget: {
      total: 0,
      categories: {
        alimentacion: { label:'Alimentación', icon:'🍽', allocated:0 },
        deudas: { label:'Deudas', icon:'💳', allocated:0 },
        hormiga: { label:'Gastos hormiga', icon:'☕', allocated:0 },
        extras: { label:'Extras', icon:'✨', allocated:0 },
      }
    },
    expenses: [],
    schedule: [],
    completed: {},
    notifiedToday: {},
    weather: null,
    // Rutina diaria fija (despertar, limpiar, estudiar, dormir)
    routines: ROUTINE_DEFAULTS.map(r => ({ id: uid(), ...r, enabled: true })),
    // Notificaciones personalizadas creadas por el usuario
    customNotifications: [],
    // Ajustes avanzados: tema, sonido, vibración, horarios, objetivos,
    // presupuesto, recordatorios (ver DEFAULT_SETTINGS en config.js)
    settings: { ...DEFAULT_SETTINGS },
    // Sistema de logros: id de logro -> fecha ISO en que se desbloqueó.
    achievements: {},
    // Registro interno: qué alertas de "gasto al límite" (Ajustes avanzados
    // → Presupuesto) ya se enviaron este mes, para no repetir el aviso.
    _budgetAlertsSent: {},
    _updatedAt: 0,
  };
}

// Arranca con el estado por defecto; initState() lo reemplaza en cuanto
// storageService termina de hidratarse (IndexedDB / migración). Como es
// `let` exportado, el resto de los módulos ven el valor actualizado
// automáticamente (binding vivo de ES modules) sin tener que re-importar.
export let state = defaultState();

/** Poda tareas cumplidas y gastos con más de HISTORY_DAYS de antigüedad,
 *  para que el historial no crezca sin límite. Las estadísticas de los
 *  últimos 365 días quedan intactas. */
function pruneHistory(s){
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - HISTORY_DAYS);
  const cutoffIso = cutoff.toISOString().slice(0,10);

  if(s.completed){
    Object.keys(s.completed).forEach(iso => {
      if(iso < cutoffIso) delete s.completed[iso];
    });
  }
  if(Array.isArray(s.expenses)){
    s.expenses = s.expenses.filter(e => !e.date || e.date >= cutoffIso);
  }
  return s;
}

export function loadState(){
  const raw = storage.getItem(STORE_KEY);
  if(!raw) return defaultState();
  try{
    const parsed = JSON.parse(raw);
    const merged = Object.assign(defaultState(), parsed, {
      // profile se mergea campo a campo (no se reemplaza entero) para que
      // datos guardados con una versión vieja de la app —que puede no
      // tener todos los campos actuales de profile— no dejen `name` u
      // otro campo en `undefined` y rompan initApp() al arrancar.
      profile: Object.assign(defaultState().profile, parsed.profile),
      budget: Object.assign(defaultState().budget, parsed.budget, {
        categories: Object.assign(defaultState().budget.categories, parsed.budget?.categories)
      }),
      routines: (parsed.routines && parsed.routines.length) ? parsed.routines : defaultState().routines,
      settings: Object.assign({ ...DEFAULT_SETTINGS }, parsed.settings),
      achievements: Object.assign({}, parsed.achievements),
    });
    merged.schedule = migrateSchedule(merged.schedule, merged.settings);
    return pruneHistory(merged);
  }catch(e){ return defaultState(); }
}

/** Hay que esperar esto UNA vez al arrancar la app (ver app.js) antes de
 *  leer/mostrar cualquier pantalla: hidrata storageService desde
 *  IndexedDB (migrando lo que hubiera en localStorage) y recién ahí
 *  carga el estado real del usuario. */
export async function initState(){
  await storage.ready();
  state = loadState();
  return state;
}

export function saveState(){
  state._updatedAt = Date.now();
  storage.setItem(STORE_KEY, JSON.stringify(state));
  cloudService.scheduleCloudPush(state);
}

export function resetState(){
  storage.removeItem(STORE_KEY);
  state = defaultState();
  return state;
}

/** Reemplaza el estado completo (usado al traer datos desde la nube). */
export function replaceState(newState){
  state = Object.assign(defaultState(), newState);
  state.schedule = migrateSchedule(state.schedule, state.settings);
  storage.setItem(STORE_KEY, JSON.stringify(state));
  return state;
}

/* ================== Respaldo / restauración ================== */

/** Arma el respaldo descargable. Incluye una vista "amigable" separada
 *  en tasks / meals / budget / settings (fácil de leer o editar a mano)
 *  y una copia cruda (_raw) de todo lo guardado en el dispositivo para
 *  garantizar una restauración 100% fiel, sin perder nada. */
export function buildBackup(){
  return {
    version: 1,
    app: 'mi-rutina',
    exportedAt: new Date().toISOString(),
    tasks: state.schedule,
    completed: state.completed,
    meals: {
      dietText: state.profile.dietText,
      comidas: state.schedule.filter(s => s.type === 'comida'),
    },
    budget: {
      total: state.budget.total,
      categories: state.budget.categories,
      expenses: state.expenses,
    },
    settings: {
      notifEnabled: state.profile.notifEnabled,
      routines: state.routines,
      customNotifications: state.customNotifications,
      advanced: state.settings,
    },
    achievements: state.achievements,
    profile: { name: state.profile.name },
    // Copia exacta de todo lo que hay en el dispositivo, para restaurar
    // sin ambigüedades aunque la forma "amigable" de arriba cambie con
    // el tiempo.
    _raw: storage.exportBackupObject(),
  };
}

/** Dispara la descarga del respaldo como archivo .json */
export function downloadBackup(){
  const backup = buildBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const fecha = new Date().toISOString().slice(0,10);
  a.href = url;
  a.download = `mi-rutina-respaldo-${fecha}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return backup;
}

/** Restaura un respaldo (objeto ya parseado desde JSON.parse). Si trae
 *  `_raw` (respaldos generados por esta misma app) se restaura tal cual,
 *  clave por clave, sin pérdida. Si no (por ejemplo, alguien editó el
 *  archivo a mano) se reconstruye el estado a partir de la forma amigable. */
export async function restoreBackup(obj){
  if(!obj || typeof obj !== 'object') throw new Error('Archivo de respaldo inválido');

  if(obj._raw){
    await storage.importBackupObject(obj._raw);
    state = pruneHistory(loadState());
    storage.setItem(STORE_KEY, JSON.stringify(state));
    return state;
  }

  // Respaldo "amigable" sin _raw: reconstrucción manual.
  const base = defaultState();
  state = pruneHistory(Object.assign(base, {
    schedule: migrateSchedule(obj.tasks || [], base.settings),
    completed: obj.completed || {},
    profile: Object.assign(base.profile, obj.profile, {
      dietText: obj.meals?.dietText || '',
      notifEnabled: !!obj.settings?.notifEnabled,
      onboarded: true,
    }),
    budget: {
      total: obj.budget?.total ?? base.budget.total,
      categories: Object.assign(base.budget.categories, obj.budget?.categories),
    },
    expenses: obj.budget?.expenses || [],
    routines: (obj.settings?.routines && obj.settings.routines.length) ? obj.settings.routines : base.routines,
    customNotifications: obj.settings?.customNotifications || [],
    settings: Object.assign({ ...base.settings }, obj.settings?.advanced),
    achievements: obj.achievements || {},
  }));
  storage.setItem(STORE_KEY, JSON.stringify(state));
  return state;
}

/** Lee un <input type="file"> con un respaldo .json y lo restaura. */
export function restoreBackupFromFile(file){
  return new Promise((resolve, reject) => {
    if(!file){ reject(new Error('No se seleccionó ningún archivo')); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try{
        const obj = JSON.parse(reader.result);
        const restored = await restoreBackup(obj);
        resolve(restored);
      }catch(e){ reject(e); }
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsText(file);
  });
}
