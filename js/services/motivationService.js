/* ================== js/services/motivationService.js ==================
   Motivación inteligente: mensajes cortos generados a partir de tus
   propios datos (racha, gasto, entrenamiento, cumplimiento). Cada
   "regla" es una función que devuelve un mensaje o null si no aplica
   todavía (por ejemplo, si no hay suficiente historial para comparar).

   A propósito, todas las reglas están pensadas en positivo — igual
   que los 4 ejemplos originales del pedido (racha, ahorro, entreno
   perfecto, cumplimiento que sube): ninguna regla "regaña" por gastar
   más o por bajar el cumplimiento. La app anima, no presiona.

   getMotivationalMessages(state) evalúa todas las reglas y devuelve
   hasta `limit` mensajes, ordenados por relevancia (weight). Si
   ninguna aplica (usuario nuevo, sin historial), devuelve un mensaje
   de bienvenida. */

import * as progressService from './progressService.js';

const MIN_STREAK_TO_CELEBRATE = 3;      // días mínimos para mostrar la racha como logro
const MIN_SPEND_DROP_PCT = 10;          // % mínimo de ahorro semana vs semana para que valga mencionarlo
const MIN_COMPLIANCE_RISE_PTS = 8;      // puntos porcentuales mínimos de mejora en cumplimiento
const MIN_PERFECT_MONTH_COUNT = 2;      // mínimo de sesiones cumplidas para celebrar "mes perfecto"

/** 🔥 Racha: celebra si ya es significativa; si recién estás
 *  empezando (o la rompiste), invita suavemente a sumar hoy. Nunca
 *  ambas cosas a la vez — es un solo "cupo" de mensaje. */
function streakMessage(state){
  const info = progressService.getStreakInfo(state);
  const days = info.todayDone ? info.current : info.confirmed;
  if(days >= MIN_STREAK_TO_CELEBRATE){
    return { id:'streak', emoji:'🔥', text:`Llevas ${days} días seguidos. ¡No rompas la racha!`, weight:3 };
  }
  if(info.todayHasItems && !info.todayDone){
    return { id:'streak-start', emoji:'💪', text:'Hoy es un buen día para sumar un día más a tu constancia.', weight:1 };
  }
  return null;
}

/** 📈 Cumplimiento: compara el promedio de esta semana vs la
 *  anterior. Solo se muestra cuando SUBE de forma notoria — una
 *  bajada no se señala, para no volver la app punitiva. */
function complianceTrendMessage(state){
  const series = progressService.getWeeklyComplianceSeries(state, 2);
  if(series.length < 2) return null;
  const [prev, curr] = series;
  const diff = curr.value - prev.value;
  if(diff < MIN_COMPLIANCE_RISE_PTS) return null;
  return { id:'compliance', emoji:'📈', text:`Tu cumplimiento subió de ${prev.value}% a ${curr.value}%.`, weight:3 };
}

/** 🥊 Entrenamiento: alguna actividad de tipo "entrenamiento" que
 *  llevas 100% cumplida en lo que va del mes (ej. "Muay Thai"). */
function trainingMessage(state){
  const perfect = progressService.getPerfectActivitiesThisMonth(state, 'entrenamiento')
    .filter(a => a.count >= MIN_PERFECT_MONTH_COUNT);
  if(!perfect.length) return null;
  const top = perfect[0];
  return { id:'training', emoji:'🥊', text:`Has completado todos los ${top.title} del mes.`, weight:2 };
}

/** 💰 Gasto: la categoría (con presupuesto asignado) que más bajó su
 *  gasto esta semana vs la anterior, si la baja es notoria. */
function spendingMessage(state){
  const cats = Object.entries(state.budget?.categories || {}).filter(([,c]) => c.allocated > 0);
  let best = null;
  cats.forEach(([key, c]) => {
    const { pctChange } = progressService.getWeekOverWeekSpend(state, key);
    if(pctChange === null) return;
    if(pctChange <= -MIN_SPEND_DROP_PCT && (!best || pctChange < best.pctChange)){
      best = { key, label: c.label, pctChange };
    }
  });
  if(!best) return null;
  return { id:'spending', emoji:'💰', text:`Esta semana gastaste un ${Math.abs(best.pctChange)}% menos en ${best.label.toLowerCase()}.`, weight:2 };
}

function fallbackMessage(){
  return { id:'fallback', emoji:'🌱', text:'Marca tus tareas de hoy para empezar a ver tu progreso acá.', weight:0 };
}

/** Evalúa las 4 reglas y devuelve hasta `limit` mensajes, del más al
 *  menos relevante. Si ninguna aplica, devuelve el mensaje de
 *  bienvenida (para que la tarjeta nunca se vea vacía). */
export function getMotivationalMessages(state, limit = 3){
  const candidates = [streakMessage, complianceTrendMessage, trainingMessage, spendingMessage]
    .map(rule => rule(state))
    .filter(Boolean)
    .sort((a,b) => b.weight - a.weight);
  return candidates.length ? candidates.slice(0, limit) : [fallbackMessage()];
}
