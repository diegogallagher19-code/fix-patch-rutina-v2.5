/* ================== js/services/alarmService.js ==================
   En una PWA de iPhone no se pueden crear alarmas reales que despierten
   el teléfono como la app Reloj. Lo que sí podemos hacer es:
     - notificaciones locales (mientras el navegador lo permita)
     - recordatorios mientras la app está abierta o en segundo plano
     - dejar la puerta abierta a integrarse con un calendario / app nativa
       más adelante sin tocar el resto de la app.

   Por eso esta capa encapsula la lógica de "alarmas" de la rutina
   (despertar, comidas, entrenamientos, recordatorios personalizados)
   y por debajo usa notificationService. Si el día de mañana cambia el
   mecanismo (push real, integración nativa, etc.) solo se toca este
   archivo.
*/
import * as notificationService from './notificationService.js';

function minutesBefore(time, minutes){
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m - minutes;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Reconstruye TODAS las alarmas a partir del estado actual de la app.
 *  Se llama cada vez que cambia el horario, las rutinas, o se activan
 *  las notificaciones, para que lo agendado nunca quede desactualizado. */
export function syncFromState(state){
  notificationService.cancelAll('rutina');
  notificationService.cancelAll('comidas');
  notificationService.cancelAll('entrenamiento');
  notificationService.cancelAll('personalizada');

  // Rutina diaria (despertar / limpiar / estudiar / dormir)
  (state.routines || []).forEach(r => {
    if(!r.enabled) return;
    notificationService.scheduleNotification({
      id: 'rutina-' + r.key,
      category: 'rutina',
      title: '✅ ' + r.label,
      body: r.label,
      time: r.time,
      meta: { key: r.key },
    });
  });

  // Agenda semanal: cada objeto inteligente agenda SU PROPIO aviso,
  // usando su campo `recordatorio` (minutos de anticipación). Antes
  // solo entrenamiento tenía anticipación (un ajuste global) y
  // actividad/trabajo no avisaban nunca; ahora cualquier tarea puede
  // traer su propio recordatorio, incluida ninguna anticipación
  // (recordatorio: 0 -> avisa justo a la hora, como comida/actividad
  // por defecto).
  const CATEGORY_BY_TYPE = { comida: 'comidas', entrenamiento: 'entrenamiento' };
  const TITLE_BY_TYPE = { comida: '🍽 Hora de comer', entrenamiento: '🥊 Entrenamiento', actividad: '✅ Actividad', trabajo: '💼 Trabajo' };
  const bodyFor = (item, lead) => {
    if(item.type === 'entrenamiento'){
      return lead > 0 ? `Hoy toca ${item.title} en ${lead} minutos` : `Hoy toca ${item.title}`;
    }
    return lead > 0 ? `En ${lead} min: ${item.title} · ${item.time}` : `${item.title} · ${item.time}`;
  };
  state.schedule.forEach(item => {
    if(!item.dias || !item.dias.length) return;
    const lead = item.recordatorio || 0;
    notificationService.scheduleNotification({
      id: 'tarea-' + item.id,
      category: CATEGORY_BY_TYPE[item.type] || 'personalizada',
      title: (item.objetivo ? '🎯 ' : '') + (TITLE_BY_TYPE[item.type] || item.title),
      body: bodyFor(item, lead),
      time: lead > 0 ? minutesBefore(item.time, lead) : item.time,
      days: item.dias,
      meta: { scheduleId: item.id },
    });
  });

  // Personalizadas: el usuario las crea directamente, solo nos
  // aseguramos de que sigan agendadas tras un reinicio de la app.
  (state.customNotifications || []).forEach(c => {
    if(!c.enabled) return;
    notificationService.scheduleNotification({
      id: 'personalizada-' + c.id,
      category: 'personalizada',
      title: c.title,
      body: c.body || '',
      time: c.time,
      days: c.days && c.days.length ? c.days : null,
    });
  });

  // Resumen diario opcional (Ajustes avanzados → Recordatorios)
  notificationService.cancelNotification('resumen-diario');
  if(state.settings?.dailySummary){
    notificationService.scheduleNotification({
      id: 'resumen-diario',
      category: 'personalizada',
      title: '📊 Resumen del día',
      body: 'Revisa cómo te fue hoy en Mi Rutina.',
      time: state.settings.dailySummaryTime || '21:00',
    });
  }
}

export const requestPermission = notificationService.requestPermission;
export const hasPermission = notificationService.hasPermission;
export const startScheduler = notificationService.startScheduler;
export const stopScheduler = notificationService.stopScheduler;
export const showInstantNotification = notificationService.showInstantNotification;
export const cancelAll = notificationService.cancelAll;
export const cancelNotification = notificationService.cancelNotification;
export const listScheduled = notificationService.listScheduled;
