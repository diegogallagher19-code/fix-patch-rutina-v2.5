/* ================== js/services/progressService.js ==================
   Toda la matemática de progreso vive acá: streaks, cumplimiento por
   categoría, promedios de N días, presupuesto respetado, etc.
   Los widgets y pantallas solo piden números/listas ya calculados. */

import { DAY_FROM_JS, isoDaysAgo, dayNameForIso } from '../config.js';

export function getLastNCompletion(state, n){
  const res = [];
  for(let i=n-1;i>=0;i--){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const items = state.schedule.filter(s=>s.dias.includes(dayName));
    const done = (state.completed[iso]||[]).length;
    const pct = items.length ? Math.round(done/items.length*100) : 0;
    res.push({iso, label: dayName.slice(0,3), pct, value: pct});
  }
  return res;
}

export function getLastNMealCompletion(state, n){
  const res = [];
  for(let i=n-1;i>=0;i--){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const meals = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='comida');
    const doneIds = state.completed[iso]||[];
    const done = meals.filter(m=>doneIds.includes(m.id)).length;
    const pct = meals.length ? Math.round(done/meals.length*100) : 0;
    res.push({iso, label: dayName.slice(0,3), value: pct});
  }
  return res;
}

export function countTrainingLast(state, days){
  let count=0;
  for(let i=0;i<days;i++){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const items = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='entrenamiento');
    const doneIds = state.completed[iso]||[];
    count += items.filter(it=>doneIds.includes(it.id)).length;
  }
  return count;
}

/* ================== Sistema de rachas ==================
   Única fuente de verdad para racha actual / mejor racha / días
   totales cumplidos. Antes, computeStreak() cortaba la racha a 0 de
   golpe si HOY quedaba algo pendiente (con tareas agendadas y sin
   terminar), así que durante todo el día se veía "0 días" aunque
   vinieras cumpliendo hace semanas. getStreakInfo() separa la racha
   "asegurada" (hasta ayer, nunca cambia a mitad del día) del aporte
   de hoy, para poder mostrar el aviso de "+1 hoy" en vez de romper
   el número principal.

   Además, un día sin nada agendado (ej. un domingo de descanso a
   propósito) ahora se trata como neutro en TODA la racha (antes solo
   pasaba con el día de hoy): no la corta ni la alarga, simplemente
   se ignora. Así un día libre planeado no te hace perder meses de
   constancia. */

/** Recorre los últimos `days` días (por defecto 365, el mismo
 *  historial que conserva state.completed — ver pruneHistory en
 *  state.js) y calcula de una sola pasada:
 *   - confirmed:           racha 100% asegurada, SIN contar hoy.
 *   - current:              racha real (confirmed + 1 si hoy ya se
 *                           cumplió al 100%).
 *   - todayDone:            ¿ya se cumplió el 100% de lo agendado hoy?
 *   - todayHasItems:        ¿hay algo agendado hoy?
 *   - best:                 racha más larga del historial (incluye
 *                           hoy si hoy ya la superó).
 *   - totalDaysCompleted:   días 100% cumplidos en el historial
 *                           disponible (incluye hoy si aplica). */
export function getStreakInfo(state, days = 365){
  let running = 0, best = 0, totalDaysCompleted = 0;
  let todayDone = false, todayHasItems = false;

  for(let i = days - 1; i >= 0; i--){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const isToday = i === 0;
    const items = state.schedule.filter(s=>s.dias.includes(dayName));

    if(isToday) todayHasItems = items.length > 0;
    if(items.length === 0) continue; // día sin nada agendado: neutro, no suma ni corta

    const done = (state.completed[iso]||[]).length >= items.length;
    if(isToday) todayDone = done;

    if(done){
      running++;
      totalDaysCompleted++;
    } else if(!isToday){
      running = 0; // un día PASADO incompleto sí corta la racha
    }
    // si es hoy y quedó incompleto, `running` se deja tal cual: el
    // día sigue en curso y todavía se puede completar.

    best = Math.max(best, running);
  }

  const confirmed = todayDone ? running - 1 : running;
  return { confirmed, current: running, todayDone, todayHasItems, best, totalDaysCompleted };
}

/** Racha actual "real" (incluye hoy si ya se cumplió). La usan
 *  dashboard.js, notificationService.js y contributionCalendar.js —
 *  se benefician automáticamente del fix de arriba sin tocar nada
 *  en esos archivos. */
export function computeStreak(state){
  return getStreakInfo(state).current;
}

/** Mejor racha histórica registrada (incluye hoy si ya la superó). */
export function computeBestStreak(state){
  return getStreakInfo(state).best;
}

/** Días totales cumplidos al 100% en el historial disponible (mismo
 *  historial de 365 días que ya usa el resto de las estadísticas). */
export function totalDaysCompleted(state){
  return getStreakInfo(state).totalDaysCompleted;
}

/** Cuánto se gastó ESTA semana (últimos 7 días, hoy incluido) vs la
 *  semana ANTERIOR (los 7 días previos a esos), opcionalmente
 *  filtrado por categoría. `pctChange` es negativo si gastaste MENOS
 *  que la semana pasada (null si la semana pasada fue $0 — no hay
 *  base para sacar un %). Usado por Motivación inteligente. */
export function getWeekOverWeekSpend(state, catKey){
  const spendInWeek = (offset) => {
    let total = 0;
    for(let i = offset; i < offset + 7; i++){
      const iso = isoDaysAgo(i);
      total += state.expenses
        .filter(e => e.date === iso && (!catKey || e.category === catKey))
        .reduce((s,e)=>s+e.amount, 0);
    }
    return total;
  };
  const thisWeek = spendInWeek(0);
  const lastWeek = spendInWeek(7);
  const pctChange = lastWeek > 0 ? Math.round((thisWeek - lastWeek) / lastWeek * 100) : null;
  return { thisWeek, lastWeek, pctChange };
}

/** Actividades de un `type` dado (por defecto 'entrenamiento') que
 *  llevas 100% cumplidas en lo que va del mes calendario. Con el
 *  modelo de "objeto inteligente" (dias: [...]) cada ítem YA es la
 *  actividad completa aunque ocurra varios días por semana (ej.
 *  "Muay Thai" con dias:['Martes','Jueves']), así que no hace falta
 *  agrupar por título como antes. Solo cuenta ítems con al menos una
 *  ocurrencia ya pasada este mes. Usado por Motivación inteligente. */
export function getPerfectActivitiesThisMonth(state, type = 'entrenamiento'){
  const items = state.schedule.filter(s => s.type === type);
  if(!items.length) return [];

  const now = new Date();
  const daysSoFar = now.getDate(); // 1..31: cuántos días van del mes, hoy incluido

  const results = [];
  items.forEach(it => {
    let count = 0, allDone = true;
    for(let i = 0; i < daysSoFar; i++){
      const iso = isoDaysAgo(i);
      const d = new Date(iso + 'T00:00:00');
      if(d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) continue;
      const dayName = DAY_FROM_JS[d.getDay()];
      if(!it.dias.includes(dayName)) continue;
      count++;
      if(!(state.completed[iso] || []).includes(it.id)) allDone = false;
    }
    if(count > 0 && allDone) results.push({ title: it.title, count });
  });

  return results.sort((a,b) => b.count - a.count);
}

/** Resumen del mes calendario en curso (mismo criterio "mes
 *  calendario" que ya usa Presupuesto para "Gastado este mes"): tareas
 *  marcadas como hechas y entrenamientos completados. Para la tarjeta
 *  rápida de Inicio (Objetivos / Entrenos / Gastado). */
export function getMonthSummary(state){
  const now = new Date();
  let tasksDone = 0, trainingDone = 0;
  Object.keys(state.completed || {}).forEach(iso => {
    const d = new Date(iso);
    if(isNaN(d) || d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) return;
    const dayName = DAY_FROM_JS[d.getDay()];
    const doneIds = state.completed[iso] || [];
    tasksDone += doneIds.length;
    const trainingItems = state.schedule.filter(s => s.dias.includes(dayName) && s.type === 'entrenamiento');
    trainingDone += trainingItems.filter(it => doneIds.includes(it.id)).length;
  });
  return { tasksDone, trainingDone };
}

export function budgetRespectedThisMonth(state, spentInCategory){
  return Object.values(state.budget.categories).every(c=>{
    const key = Object.keys(state.budget.categories).find(k=>state.budget.categories[k]===c);
    return c.allocated===0 || spentInCategory(key) <= c.allocated;
  });
}

/** Total de objetivos (tareas marcadas como hechas) en toda la historia. */
export function totalObjectivesCompleted(state){
  return Object.values(state.completed || {}).reduce((sum, arr) => sum + (arr?.length || 0), 0);
}

/* ================== Motor de estadística ampliado ==================
   A partir de acá: promedios semanal/mensual, racha máxima, mejor/peor
   día, comidas cumplidas, entrenamientos y gasto promedio. Todo se
   calcula sobre `state`, sin tocar el DOM — solo devuelve números. */

function avgPct(list){
  if(!list.length) return 0;
  return Math.round(list.reduce((s,d)=>s+(d.pct ?? d.value ?? 0),0) / list.length);
}

/** Promedio de cumplimiento de rutina en los últimos 7 / 30 días. */
export function getWeeklyAverage(state){ return avgPct(getLastNCompletion(state, 7)); }
export function getMonthlyAverage(state){ return avgPct(getLastNCompletion(state, 30)); }

/** Mejor y peor día de la semana (Lunes..Domingo) según el promedio
 *  histórico de cumplimiento de ese día, mirando hasta `days` atrás. */
export function getBestWorstDay(state, days = 90){
  const sums = {}, counts = {};
  for(let i=0;i<days;i++){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const items = state.schedule.filter(s=>s.dias.includes(dayName));
    if(!items.length) continue;
    const done = (state.completed[iso]||[]).length;
    const pct = Math.round(done/items.length*100);
    sums[dayName] = (sums[dayName]||0) + pct;
    counts[dayName] = (counts[dayName]||0) + 1;
  }
  const avgs = Object.keys(sums).map(day => ({ day, pct: Math.round(sums[day]/counts[day]) }));
  if(!avgs.length) return { best: null, worst: null };
  avgs.sort((a,b)=> b.pct - a.pct);
  return { best: avgs[0], worst: avgs[avgs.length-1] };
}

/** Comidas cumplidas: total marcadas / total programadas en los
 *  últimos `days` días, con su %. */
export function getMealsStats(state, days = 30){
  let done = 0, total = 0;
  for(let i=0;i<days;i++){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const meals = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='comida');
    const doneIds = state.completed[iso]||[];
    total += meals.length;
    done += meals.filter(m=>doneIds.includes(m.id)).length;
  }
  return { done, total, pct: total ? Math.round(done/total*100) : 0 };
}

/** Entrenamientos: cumplidos / programados en los últimos `days` días. */
export function getTrainingStats(state, days = 30){
  let done = 0, total = 0;
  for(let i=0;i<days;i++){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const items = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='entrenamiento');
    const doneIds = state.completed[iso]||[];
    total += items.length;
    done += items.filter(it=>doneIds.includes(it.id)).length;
  }
  return { done, total, pct: total ? Math.round(done/total*100) : 0 };
}

/** Total histórico (todo lo guardado en state.completed) de comidas y
 *  entrenamientos cumplidos — usado por el sistema de logros. */
export function totalMealsCompleted(state){
  let count = 0;
  Object.keys(state.completed || {}).forEach(iso => {
    const d = new Date(iso);
    if(isNaN(d)) return;
    const dayName = DAY_FROM_JS[d.getDay()];
    const items = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='comida');
    const doneIds = state.completed[iso]||[];
    count += items.filter(it=>doneIds.includes(it.id)).length;
  });
  return count;
}
export function totalTrainingCompleted(state){
  let count = 0;
  Object.keys(state.completed || {}).forEach(iso => {
    const d = new Date(iso);
    if(isNaN(d)) return;
    const dayName = DAY_FROM_JS[d.getDay()];
    const items = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='entrenamiento');
    const doneIds = state.completed[iso]||[];
    count += items.filter(it=>doneIds.includes(it.id)).length;
  });
  return count;
}

/** Gasto promedio diario en los últimos `days` días (CLP). */
export function getAverageDailySpend(state, days = 30){
  let total = 0;
  for(let i=0;i<days;i++){
    const iso = isoDaysAgo(i);
    total += state.expenses.filter(e=>e.date===iso).reduce((s,e)=>s+e.amount,0);
  }
  return Math.round(total / days);
}

/** Cuántos meses calendario seguidos (contando el actual hacia atrás)
 *  se respetó el presupuesto de todas las categorías. Útil para el
 *  logro "Sin gastar de más". */
export function budgetRespectedStreakMonths(state){
  let streak = 0;
  const cats = Object.entries(state.budget.categories);
  if(!cats.some(([,c])=>c.allocated>0)) return 0;
  for(let m=0; m<24; m++){
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-m);
    const y = d.getFullYear(), mo = d.getMonth();
    const ok = cats.every(([key,c])=>{
      if(!c.allocated) return true;
      const spent = state.expenses
        .filter(e=>e.category===key)
        .filter(e=>{ const ed = new Date(e.date); return ed.getFullYear()===y && ed.getMonth()===mo; })
        .reduce((s,e)=>s+e.amount,0);
      return spent <= c.allocated;
    });
    if(ok) streak++; else break;
  }
  return streak;
}

/* ================== V2.3.3 · Estadísticas avanzadas ==================
   Series de tiempo (para los 6 gráficos) + métricas con rango
   seleccionable (7/30/90/365 días). Dos helpers internos hacen todo
   el trabajo pesado agrupando por semana o por mes con el MISMO
   criterio (isoDaysAgo/dayNameForIso) que usa el resto del motor, así
   los números siempre calzan con los que ya se ven en Estadísticas. */

/** Agrupa los últimos `weeksCount` semanas (Lunes→Domingo, igual que
 *  el calendario de contribuciones) aplicando `dayFn` día por día y
 *  combinando cada semana con `reduceFn`. */
function buildWeeklySeries(weeksCount, dayFn, reduceFn){
  const daysBack = weeksCount * 7 + 7; // margen para poder alinear la primera semana
  const days = [];
  for(let i = daysBack - 1; i >= 0; i--){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const d = new Date(); d.setDate(d.getDate() - i);
    days.push({ iso, jsDay: d.getDay(), value: dayFn(iso, dayName) });
  }
  const weeks = groupIntoWeeks(days);
  return weeks.slice(-weeksCount).map(week => {
    const real = week.filter(Boolean);
    const label = real.length ? new Date(real[0].iso + 'T00:00:00').toLocaleDateString('es-CL', { day:'numeric', month:'short' }) : '';
    return { label, value: real.length ? reduceFn(real.map(r => r.value)) : 0 };
  });
}

/** Igual que arriba pero agrupado por mes calendario (usa el mismo
 *  `iso` que ya se usa como llave de state.completed/state.expenses,
 *  solo se le toma el prefijo AAAA-MM para agrupar). */
function buildMonthlySeries(monthsCount, dayFn, reduceFn){
  const daysBack = monthsCount * 31 + 31;
  const buckets = new Map();
  for(let i = 0; i < daysBack; i++){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const key = iso.slice(0, 7); // 'AAAA-MM'
    if(!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(dayFn(iso, dayName));
  }
  const keys = [...buckets.keys()].sort().slice(-monthsCount);
  return keys.map(key => {
    const [y, m] = key.split('-').map(Number);
    const label = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month:'short' });
    return { label, value: reduceFn(buckets.get(key)) };
  });
}

const avg = vals => Math.round(vals.reduce((a,b)=>a+b,0) / vals.length);
const sum = vals => vals.reduce((a,b)=>a+b,0);

/** 📈 Cumplimiento semanal: % promedio de rutina cumplida por semana. */
export function getWeeklyComplianceSeries(state, weeksCount = 10){
  return buildWeeklySeries(weeksCount, (iso, dayName) => {
    const items = state.schedule.filter(s=>s.dias.includes(dayName));
    return items.length ? Math.round((state.completed[iso]||[]).length/items.length*100) : 0;
  }, avg);
}

/** 📈 Cumplimiento mensual: % promedio de rutina cumplida por mes. */
export function getMonthlyComplianceSeries(state, monthsCount = 6){
  return buildMonthlySeries(monthsCount, (iso, dayName) => {
    const items = state.schedule.filter(s=>s.dias.includes(dayName));
    return items.length ? Math.round((state.completed[iso]||[]).length/items.length*100) : 0;
  }, avg);
}

/** 🍽 Comidas cumplidas: % de comidas cumplidas por semana. */
export function getMealsWeeklySeries(state, weeksCount = 10){
  return buildWeeklySeries(weeksCount, (iso, dayName) => {
    const meals = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='comida');
    if(!meals.length) return 0;
    const doneIds = state.completed[iso]||[];
    return Math.round(meals.filter(m=>doneIds.includes(m.id)).length/meals.length*100);
  }, avg);
}

/** 🥊 Entrenamientos por mes: cuántas sesiones se completaron cada mes. */
export function getTrainingByMonthSeries(state, monthsCount = 6){
  return buildMonthlySeries(monthsCount, (iso, dayName) => {
    const items = state.schedule.filter(s=>s.dias.includes(dayName) && s.type==='entrenamiento');
    const doneIds = state.completed[iso]||[];
    return items.filter(it=>doneIds.includes(it.id)).length;
  }, sum);
}

/** 💵 Gasto diario, adaptado según el rango pedido para que el
 *  gráfico siga siendo legible: ≤31 días → un punto por día,
 *  ≤120 → por semana, más → por mes. */
export function getSpendSeries(state, days = 30){
  const spendOnDay = iso => state.expenses.filter(e=>e.date===iso).reduce((s,e)=>s+e.amount,0);
  if(days <= 31){
    const out = [];
    for(let i = days - 1; i >= 0; i--){
      const iso = isoDaysAgo(i);
      out.push({ label: new Date(iso + 'T00:00:00').toLocaleDateString('es-CL', { day:'numeric', month:'short' }), value: spendOnDay(iso) });
    }
    return out;
  }
  if(days <= 120) return buildWeeklySeries(Math.ceil(days/7), (iso) => spendOnDay(iso), sum);
  return buildMonthlySeries(Math.ceil(days/30), (iso) => spendOnDay(iso), sum);
}

/** 📊 Gasto por categoría dentro del rango seleccionado. */
export function getSpendByCategoryInRange(state, days = 30){
  const inRange = new Set();
  for(let i=0;i<days;i++) inRange.add(isoDaysAgo(i));
  return Object.entries(state.budget.categories).map(([key,c]) => ({
    key, label: c.label,
    value: state.expenses.filter(e=>e.category===key && inRange.has(e.date)).reduce((s,e)=>s+e.amount,0),
  }));
}

/** ✅ Tareas completadas dentro del rango seleccionado. */
export function getTasksCompletedInRange(state, days = 30){
  let count = 0;
  for(let i=0;i<days;i++) count += (state.completed[isoDaysAgo(i)]||[]).length;
  return count;
}

/** Bundle único para la pantalla "Estadísticas avanzadas": las 7
 *  métricas + las 6 series de los gráficos, todo para el rango
 *  seleccionado (7/30/90/365 días vía los tabs de la pantalla). */
export function computeAdvancedStats(state, days = 30){
  const { best, worst } = getBestWorstDay(state, days);
  return {
    days,
    weeklyAvg: getWeeklyAverage(state),
    monthlyAvg: getMonthlyAverage(state),
    bestDay: best,
    worstDay: worst,
    training: getTrainingStats(state, days).done,
    tasksCompleted: getTasksCompletedInRange(state, days),
    avgSpend: getAverageDailySpend(state, days),
    weeklyComplianceSeries: getWeeklyComplianceSeries(state, 10),
    monthlyComplianceSeries: getMonthlyComplianceSeries(state, 6),
    spendSeries: getSpendSeries(state, days),
    spendByCategory: getSpendByCategoryInRange(state, days),
    trainingByMonth: getTrainingByMonthSeries(state, 6),
    mealsWeeklySeries: getMealsWeeklySeries(state, 10),
  };
}

/** Bundle único con todo lo que piden las Estadísticas y los Logros,
 *  para no recalcular lo mismo varias veces por pantalla. */
export function computeFullStats(state){
  const streakInfo = getStreakInfo(state);
  return {
    weeklyAvg: getWeeklyAverage(state),
    monthlyAvg: getMonthlyAverage(state),
    currentStreak: streakInfo.current,
    confirmedStreak: streakInfo.confirmed,
    todayStreakDone: streakInfo.todayDone,
    bestStreak: streakInfo.best,
    totalDaysCompleted: streakInfo.totalDaysCompleted,
    bestWorstDay: getBestWorstDay(state),
    meals30: getMealsStats(state, 30),
    training7: getTrainingStats(state, 7),
    training30: getTrainingStats(state, 30),
    totalMeals: totalMealsCompleted(state),
    totalTraining: totalTrainingCompleted(state),
    totalTasks: totalObjectivesCompleted(state),
    avgSpend30: getAverageDailySpend(state, 30),
    avgSpend7: getAverageDailySpend(state, 7),
    budgetStreakMonths: budgetRespectedStreakMonths(state),
  };
}

/* ================== V2.3.1 · Calendario de contribuciones ==================
   Estilo GitHub: un cuadrito por día, coloreado según % de cumplimiento
   de la rutina de ESE día (mismo cálculo que getLastNCompletion, día por
   día). Se agrupa en semanas (columnas, Lunes arriba) para pintarlo como
   grilla y se calculan los "insights" (mejor semana, racha rota, etc.)
   que pide la vista. */

/** Convierte un % de cumplimiento en un nivel 0-4:
 *    0  ⚫ sin actividad   (0%)
 *    1  🟤 hasta 25%
 *    2  🟠 hasta 50%
 *    3  🟡 hasta 75%
 *    4  🟢 más de 75% (76-100%)              */
export function pctToLevel(pct){
  if(pct <= 0) return 0;
  if(pct <= 25) return 1;
  if(pct <= 50) return 2;
  if(pct <= 75) return 3;
  return 4;
}

/** Día a día (más antiguo → más reciente) con su % y nivel. `days=371`
 *  cubre ~53 semanas, igual que el gráfico de contribuciones de GitHub. */
export function getContributionData(state, days = 371){
  const out = [];
  for(let i = days - 1; i >= 0; i--){
    const iso = isoDaysAgo(i);
    const dayName = dayNameForIso(i);
    const d = new Date(); d.setDate(d.getDate() - i);
    const items = state.schedule.filter(s => s.dias.includes(dayName));
    const doneIds = state.completed[iso] || [];
    const done = items.filter(it => doneIds.includes(it.id)).length;
    const total = items.length;
    const pct = total ? Math.round(done/total*100) : 0;
    out.push({ iso, jsDay: d.getDay(), dayName, done, total, pct, level: pctToLevel(pct) });
  }
  return out;
}

/** Agrupa la lista cronológica en columnas de 7 (Lunes arriba, Domingo
 *  abajo) — exactamente como se pinta la grilla, así la UI y los
 *  insights (ej. "mejor semana") usan la misma agrupación. */
export function groupIntoWeeks(data){
  const weeks = [];
  let current = null;
  data.forEach(day => {
    const mondayIndex = (day.jsDay + 6) % 7; // jsDay: 0=Dom..6=Sáb → 0=Lun..6=Dom
    if(mondayIndex === 0 || !current){
      if(current) weeks.push(current);
      current = new Array(7).fill(null);
    }
    current[mondayIndex] = day;
  });
  if(current) weeks.push(current);
  return weeks;
}

/** "De un vistazo": cuántos días cumpliste, qué semana fue mejor y
 *  dónde se rompió la racha más reciente (para no tener que leer la
 *  grilla cuadrito por cuadrito). */
export function getContributionInsights(data){
  const totalDays = data.length;
  const activeDays = data.filter(d => d.level > 0).length;
  const perfectDays = data.filter(d => d.level === 4 && d.pct >= 100).length;

  const weeks = groupIntoWeeks(data);
  let bestWeek = null;
  weeks.forEach(week => {
    const real = week.filter(Boolean);
    if(real.length < 4) return; // semana muy incompleta (la primera o la actual), no se compara
    const avg = Math.round(real.reduce((s,d)=>s+d.pct,0) / real.length);
    if(!bestWeek || avg >= bestWeek.avg){
      bestWeek = { avg, startIso: real[0].iso, endIso: real[real.length-1].iso };
    }
  });

  // Racha rota más reciente (se ignora el día de hoy, que aún está en curso)
  let run = 0, lastBreak = null;
  data.slice(0, -1).forEach(d => {
    if(d.level === 4){ run++; }
    else {
      if(run >= 2) lastBreak = { brokenIso: d.iso, previousRun: run };
      run = 0;
    }
  });

  return { totalDays, activeDays, perfectDays, bestWeek, lastBreak };
}

/** Resumen de "hoy" desglosado por categoría, para el panel de progreso
 *  tipo ████████░░ 84% ✔ Rutina / 🍽 Alimentación / 🥊 Entrenamiento / 💰 Presupuesto */
export function getTodayBreakdown(state, todayDayName, spentInCategory, totalAllocated, totalSpentFn){
  const iso = new Date().toISOString().slice(0,10);
  const doneList = state.completed[iso] || [];
  const todayItems = state.schedule.filter(s => s.dias.includes(todayDayName));

  const pctFor = (type) => {
    const items = type ? todayItems.filter(i => i.type === type) : todayItems.filter(i => i.type !== 'comida');
    if(!items.length) return null;
    const done = items.filter(i => doneList.includes(i.id)).length;
    return Math.round(done / items.length * 100);
  };

  const rutina = pctFor(null);     // todo lo que no es comida (actividad/trabajo)
  const comidas = pctFor('comida');
  const entrenamiento = pctFor('entrenamiento');

  const allocated = totalAllocated();
  const spent = totalSpentFn();
  const presupuesto = allocated ? Math.max(0, 100 - Math.round(spent/allocated*100)) : null;

  const parts = [rutina, comidas, entrenamiento, presupuesto].filter(v => v !== null);
  const overall = parts.length ? Math.round(parts.reduce((a,b)=>a+b,0) / parts.length) : 0;

  return {
    overall,
    rutina: rutina ?? 0,
    comidas: comidas ?? 0,
    entrenamiento: entrenamiento ?? 0,
    presupuesto: presupuesto ?? 0,
  };
}
