/* ================== js/ui/stats.js ==================
   Pantalla de Estadísticas. Arriba un resumen rápido tipo:

     Hoy
     ██████████░ 82%
     ✔ Rutina  🍽 Comidas  💪 Ejercicio  💰 Presupuesto
     ──────────────
     Últimos 30 días  █████████░░ 78%
     ──────────────
     🔥 Sistema de rachas
     Racha actual            12 días · +1 hoy
     Mejor racha             21 días
     Días totales cumplidos  87

   …y debajo el motor de estadística completo: promedio semanal/mensual,
   mejor/peor día, comidas cumplidas, entrenamiento, gasto promedio y el
   sistema de logros con progreso. */
import { state, saveState } from '../state.js';
import { DAY_FROM_JS, todayDayName, fmtCLP } from '../config.js';
import * as progressService from '../services/progressService.js';
import * as achievementsService from '../services/achievementsService.js';
import { renderProgressPanel } from '../widgets/progressWidget.js';
import { renderRangeAverage } from '../widgets/weeklyWidget.js';
import { renderRachaCard } from '../widgets/streakWidget.js';
import { renderBudgetDistributionPie, renderFoodUsagePie } from '../widgets/budgetWidget.js';
import { renderContributionCalendarCard, initContributionCalendar } from '../widgets/contributionCalendar.js';
import { renderBarChart, legendNote } from '../utils/charts.js';
import { spentInCategory, totalAllocated } from './budget.js';

function totalSpentTodayFn(){
  return Object.keys(state.budget.categories).reduce((s,k)=>s+spentInCategory(k), 0);
}

export function renderEstadisticas(){
  renderContribCalendar();
  renderHoyResumen();
  renderRango30Dias();
  renderRachaYObjetivos();
  renderDetalle();
}

function renderContribCalendar(){
  const el = document.getElementById('contribCalendarArea');
  if(!el) return;
  el.innerHTML = renderContributionCalendarCard();
  initContributionCalendar();
}

function renderHoyResumen(){
  const breakdown = progressService.getTodayBreakdown(
    state, todayDayName(), spentInCategory, totalAllocated, totalSpentTodayFn
  );
  const el = document.getElementById('statsHoy');
  if(!el) return;
  el.innerHTML = `
    <div class="card">
      <div class="card-head"><h3>Hoy</h3><span style="font-weight:800; color:var(--accent);">${breakdown.overall}%</span></div>
      <div class="progress-bar" style="margin-bottom:14px;"><div class="progress-fill" style="width:${breakdown.overall}%"></div></div>
      ${renderProgressPanel(breakdown)}
    </div>`;
}

function renderRango30Dias(){
  const el = document.getElementById('statsRango');
  if(!el) return;
  const avg = progressService.getMonthlyAverage(state);
  el.innerHTML = `<div class="card">${renderRangeAverage('Últimos 30 días', avg)}</div>`;
}

function renderRachaYObjetivos(){
  const el = document.getElementById('statsRachaObjetivos');
  if(!el) return;
  const streakInfo = progressService.getStreakInfo(state);
  el.innerHTML = renderRachaCard(streakInfo);
}

function renderDetalle(){
  const stats = progressService.computeFullStats(state);

  // ---- Promedios ----
  document.getElementById('avgWeek').textContent = stats.weeklyAvg + '%';
  document.getElementById('avgMonth').textContent = stats.monthlyAvg + '%';
  document.getElementById('avgBestStreak').textContent = stats.bestStreak + ' días';

  // ---- Mejor / peor día ----
  const { best, worst } = stats.bestWorstDay;
  document.getElementById('bestDayName').textContent = best ? best.day : '—';
  document.getElementById('bestDayPct').textContent = best ? `mejor día · ${best.pct}%` : 'mejor día';
  document.getElementById('worstDayName').textContent = worst ? worst.day : '—';
  document.getElementById('worstDayPct').textContent = worst ? `peor día · ${worst.pct}%` : 'peor día';

  // ---- Gráficos ----
  document.getElementById('barCompliance').innerHTML =
    renderBarChart(progressService.getLastNCompletion(state, 7)) + legendNote('% de tu rutina cumplida por día');
  document.getElementById('barMeals').innerHTML =
    renderBarChart(progressService.getLastNMealCompletion(state, 7)) + legendNote('% de comidas marcadas por día');
  document.getElementById('mealsStatsLine').innerHTML =
    `Últimos 30 días: <b>${stats.meals30.done} / ${stats.meals30.total}</b> comidas cumplidas (${stats.meals30.pct}%) · Histórico: <b>${stats.totalMeals}</b> comidas cumplidas en total.`;

  const last7Spend = [];
  for(let i=6;i>=0;i--){
    const d = new Date(); d.setDate(d.getDate()-i);
    const iso = d.toISOString().slice(0,10);
    const total = state.expenses.filter(e=>e.date===iso).reduce((s,e)=>s+e.amount,0);
    last7Spend.push({label: DAY_FROM_JS[d.getDay()].slice(0,3), value: total});
  }
  document.getElementById('barChart').innerHTML = renderBarChart(last7Spend) + legendNote('Gasto registrado por día (CLP)');
  document.getElementById('spendStatsLine').innerHTML =
    `Gasto promedio diario: <b>${fmtCLP(stats.avgSpend7)}</b> (últimos 7 días) · <b>${fmtCLP(stats.avgSpend30)}</b> (últimos 30 días).`;

  // ---- Entrenamiento ----
  document.getElementById('trainWeek').textContent = stats.training7.done;
  document.getElementById('trainMonth').textContent = stats.training30.done;
  document.getElementById('trainTotal').textContent = stats.totalTraining;

  // ---- Tortas de presupuesto ----
  document.getElementById('pieChartBudget').innerHTML = renderBudgetDistributionPie(state.budget.categories);
  const spent = spentInCategory('alimentacion');
  const rest = Math.max(0, state.budget.categories.alimentacion.allocated - spent);
  document.getElementById('pieChartFood').innerHTML = renderFoodUsagePie(spent, rest);

  // ---- Logros ----
  const achievements = achievementsService.evaluate(state);
  const unlockedCount = achievements.filter(a=>a.unlocked).length;
  document.getElementById('badgesUnlockedCount').textContent = `${unlockedCount} / ${achievements.length}`;
  document.getElementById('badgesGrid').innerHTML = achievements.map(a => `
    <div class="badge-tile ${a.unlocked?'unlocked':''}" title="${a.desc}">
      <span class="em">${a.emoji}</span>
      <span class="lb">${a.label}</span>
      ${a.unlocked
        ? `<span class="badge-date">✔ ${new Date(a.unlockedAt).toLocaleDateString('es-CL')}</span>`
        : `<div class="mini-bar"><div class="mini-bar-fill" style="width:${a.progressPct}%"></div></div>
           <span class="badge-date" style="color:var(--text-dim);">${Math.min(a.value,a.target)} / ${a.target}</span>`}
    </div>`).join('');

  // Guarda cualquier logro nuevo detectado mientras se navega por Stats
  // (por si algo cambió sin pasar por dashboard.js, ej. restaurar un respaldo).
  const fresh = achievementsService.checkNewly(state);
  if(fresh.length) saveState();

  // ---- Análisis ----
  const cats = state.budget.categories;
  let worstCat = Object.entries(cats).map(([k,c])=>({k,c, spent: spentInCategory(k)})).sort((a,b)=> (b.spent/(b.c.allocated||1)) - (a.spent/(a.c.allocated||1)))[0];
  const pct = worstCat.c.allocated ? Math.round(worstCat.spent/worstCat.c.allocated*100) : 0;
  document.getElementById('insightText').innerHTML = worstCat.c.allocated ?
    `Tu categoría con mayor uso es <b>${worstCat.c.label}</b>, con ${pct}% de su presupuesto gastado este mes. Si esto se repite, considera mover parte de <b>Extras</b> hacia ${worstCat.c.label.toLowerCase()} desde Presupuesto.` :
    `Aún no defines montos en tus categorías. Edítalos en Presupuesto para ver análisis aquí.`;
}
