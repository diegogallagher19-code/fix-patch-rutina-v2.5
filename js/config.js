/* ================== CONFIGURACIÓN OPCIONAL DE NUBE / PUSH ================== */
/* Pega aquí tus credenciales de Supabase y tu llave VAPID para activar
   sincronización entre dispositivos y notificaciones push reales.
   Mientras estén vacías, la app funciona 100% local sin ningún error. */
export const CONFIG = {
  SUPABASE_URL: '',       // ej: 'https://xxxxx.supabase.co'
  SUPABASE_ANON_KEY: '',  // tu "anon public key" de Supabase
  VAPID_PUBLIC_KEY: '',   // tu llave pública VAPID para Web Push
};
export function isCloudConfigured(){ return !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY); }

export const STORE_KEY = 'mi_rutina_v4_state';
export const DAYS = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export const DAY_FROM_JS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
export const TYPE_LABELS = {actividad:'Actividad', comida:'Comida', trabajo:'Trabajo', entrenamiento:'Entrenamiento'};
export const TYPE_COLORS = {comida:'var(--green)', actividad:'var(--accent)', trabajo:'var(--blue)', entrenamiento:'var(--pink)'};

export const ROUTINE_DEFAULTS = [
  { key:'despertar', label:'Hora de despertar', icon:'⏰', time:'07:00' },
  { key:'limpiar',   label:'Limpiar',            icon:'🧹', time:'19:00' },
  { key:'estudiar',  label:'Estudiar',            icon:'📚', time:'20:00' },
  { key:'dormir',    label:'Dormir',              icon:'😴', time:'23:00' },
];

/* Ajustes avanzados: valores por defecto. Todo lo que viva bajo
   state.settings pasa por acá para tener un único lugar con los
   valores "de fábrica" (tema, sonido, vibración, horarios,
   objetivos, presupuesto, recordatorios). */
export const DEFAULT_SETTINGS = {
  theme: 'dark',              // 'dark' | 'light' | 'auto'
  sound: true,                 // sonido al notificar / completar
  vibration: true,              // vibración al notificar / completar (si el dispositivo soporta)
  weeklyGoalPct: 80,            // meta de cumplimiento semanal (%) usada en Estadísticas/Logros
  reminderLeadMinutes: 30,      // minutos de anticipación para el aviso de entrenamiento
  quietStart: '',               // 'HH:MM' inicio de horario "no molestar" (vacío = desactivado)
  quietEnd: '',                 // 'HH:MM' fin de horario "no molestar"
  budgetAlertPct: 90,           // % del presupuesto de una categoría que dispara alerta
  dailySummary: false,          // resumen diario de cumplimiento por notificación
  dailySummaryTime: '21:00',    // hora del resumen diario
};

export function uid(){ return Math.random().toString(36).slice(2,9); }
export function fmtCLP(n){ n = Math.round(n||0); return '$' + n.toLocaleString('es-CL'); }
export function todayISO(){ return new Date().toISOString().slice(0,10); }
export function todayDayName(){ return DAY_FROM_JS[new Date().getDay()]; }
export function isoDaysAgo(i){
  const d = new Date(); d.setDate(d.getDate()-i);
  return d.toISOString().slice(0,10);
}
export function dayNameForIso(i){
  const d = new Date(); d.setDate(d.getDate()-i);
  return DAY_FROM_JS[d.getDay()];
}
