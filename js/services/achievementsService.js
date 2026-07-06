/* ================== js/services/achievementsService.js ==================
   Sistema de logros. Se apoya 100% en los números que ya calcula
   progressService (computeFullStats) — este módulo solo define las
   metas y decide qué está desbloqueado.

   evaluate(state)    → lista completa de logros con su progreso, listos
                         para pintar (usado en Estadísticas).
   checkNewly(state)  → detecta los que se acaban de desbloquear desde
                         la última vez (comparando contra
                         state.achievements) y los marca con fecha.
                         Se llama justo después de guardar una acción
                         relevante (completar tarea, registrar gasto...)
                         para poder celebrar el logro nuevo una sola vez. */

import * as progressService from './progressService.js';

function buildDefs(stats, weeklyGoalPct){
  return [
    { id:'first_week',    emoji:'🥇', label:'Primera semana completa', desc:'7 días seguidos cumpliendo tu rutina al 100%.',         value: stats.bestStreak,   target: 7 },
    { id:'days_30',       emoji:'🥇', label:'30 días',                 desc:'Racha de 30 días seguidos cumpliendo tu rutina.',        value: stats.bestStreak,   target: 30 },
    { id:'days_100',      emoji:'💎', label:'100 días',                desc:'Racha de 100 días seguidos. Nivel disciplina total.',    value: stats.bestStreak,   target: 100 },
    { id:'tasks_100',     emoji:'🥇', label:'100 tareas',              desc:'100 tareas marcadas como hechas en total.',              value: stats.totalTasks,   target: 100 },
    { id:'tasks_500',     emoji:'🏅', label:'500 tareas',              desc:'500 tareas marcadas como hechas en total.',              value: stats.totalTasks,   target: 500 },
    { id:'training_10',   emoji:'🥊', label:'10 entrenamientos',       desc:'Tus primeras 10 sesiones de entrenamiento completadas.', value: stats.totalTraining,target: 10 },
    { id:'training_50',   emoji:'🥇', label:'50 entrenamientos',       desc:'50 sesiones de entrenamiento completadas.',              value: stats.totalTraining,target: 50 },
    { id:'meals_100',     emoji:'🍽', label:'100 comidas cumplidas',   desc:'100 comidas marcadas como cumplidas.',                   value: stats.totalMeals,   target: 100 },
    { id:'no_overspend',  emoji:'🥇', label:'Sin gastar de más',       desc:'Presupuesto respetado en todas tus categorías este mes.',value: stats.budgetStreakMonths, target: 1 },
    { id:'no_overspend_3',emoji:'💰', label:'3 meses sin excesos',     desc:'Presupuesto respetado 3 meses seguidos.',                value: stats.budgetStreakMonths, target: 3 },
    { id:'weekly_goal',   emoji:'🎯', label:'Meta semanal',            desc:`Alcanza tu meta semanal de cumplimiento (${weeklyGoalPct}%).`, value: stats.weeklyAvg, target: weeklyGoalPct },
  ];
}

/** Lista completa de logros con progreso, para pintar en la UI. */
export function evaluate(state){
  const stats = progressService.computeFullStats(state);
  const goal = state.settings?.weeklyGoalPct ?? 80;
  return buildDefs(stats, goal).map(a => ({
    ...a,
    unlocked: a.value >= a.target,
    progressPct: a.target > 0 ? Math.max(0, Math.min(100, Math.round((a.value / a.target) * 100))) : 0,
    unlockedAt: (state.achievements && state.achievements[a.id]) || null,
  }));
}

/** Marca con fecha los logros recién desbloqueados (los que aún no
 *  estaban en state.achievements) y devuelve solo esos, para que la
 *  UI los celebre una única vez. No llama a saveState() — quien
 *  invoque esto debe guardar el estado si hay logros nuevos. */
export function checkNewly(state){
  state.achievements = state.achievements || {};
  const list = evaluate(state);
  const fresh = [];
  list.forEach(a => {
    if(a.unlocked && !state.achievements[a.id]){
      state.achievements[a.id] = new Date().toISOString();
      fresh.push(a);
    }
  });
  return fresh;
}

export function totalUnlockedCount(state){
  return evaluate(state).filter(a=>a.unlocked).length;
}
