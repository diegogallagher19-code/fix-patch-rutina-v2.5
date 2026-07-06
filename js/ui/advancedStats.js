/* ================== js/ui/advancedStats.js ==================
   V2.3.3 · Estadísticas avanzadas.

   Pantalla aparte (se abre desde Estadísticas → "Ver estadísticas
   avanzadas"), inspirada en el mockup de reporte que mandaste: arriba
   un selector de rango tipo tabs (Semana/Mes/3 meses/Año) que controla
   TODA la pantalla, debajo las 7 métricas y los 6 gráficos pedidos.

   Todo el cálculo vive en progressService.computeAdvancedStats(state,
   days) — acá solo se pinta y se maneja el tab seleccionado. */
import { state } from '../state.js';
import * as progressService from '../services/progressService.js';
import { renderLineChart, renderBarChart, legendNote } from '../utils/charts.js';
import { CATEGORY_COLORS } from '../widgets/budgetWidget.js';
import { fmtCLP } from '../config.js';

const RANGES = [
  { days: 7,   label: 'Semana' },
  { days: 30,  label: 'Mes' },
  { days: 90,  label: '3 meses' },
  { days: 365, label: 'Año' },
];

let currentDays = 30; // "Mes" por defecto

export function renderStatsAvanzadas(){
  renderRangeTabs();
  renderMetrics();
  renderCharts();
}

function renderRangeTabs(){
  const el = document.getElementById('advStatsRangeTabs');
  if(!el) return;
  el.innerHTML = RANGES.map(r => `
    <button class="seg-tab ${currentDays===r.days ? 'active' : ''}" data-days="${r.days}">${r.label}</button>`).join('');
  el.querySelectorAll('[data-days]').forEach(btn => {
    btn.onclick = () => {
      currentDays = Number(btn.dataset.days);
      renderStatsAvanzadas();
    };
  });
}

function renderMetrics(){
  const el = document.getElementById('advStatsMetrics');
  if(!el) return;
  const s = progressService.computeAdvancedStats(state, currentDays);
  const tiles = [
    { num: `${s.weeklyAvg}%`,  lb: 'Promedio semanal' },
    { num: `${s.monthlyAvg}%`, lb: 'Promedio mensual' },
    { num: s.bestDay ? `${s.bestDay.pct}%` : '—',  lb: s.bestDay ? `Mejor día · ${s.bestDay.day}` : 'Mejor día' },
    { num: s.worstDay ? `${s.worstDay.pct}%` : '—', lb: s.worstDay ? `Peor día · ${s.worstDay.day}` : 'Peor día' },
    { num: `${s.training}`,        lb: 'Entrenamientos' },
    { num: `${s.tasksCompleted}`,  lb: 'Tareas completadas' },
    { num: fmtCLP(s.avgSpend),    lb: 'Gasto promedio diario' },
  ];
  el.innerHTML = tiles.map(t => `<div class="stat-box"><div class="num">${t.num}</div><div class="lb">${t.lb}</div></div>`).join('');
}

function renderCharts(){
  const s = progressService.computeAdvancedStats(state, currentDays);
  const rangeLabel = (RANGES.find(r => r.days === currentDays) || {}).label || '';

  document.getElementById('chartCumplimientoSemanal').innerHTML =
    renderLineChart(s.weeklyComplianceSeries, { color:'--green' }) +
    legendNote('% promedio de cumplimiento de tu rutina, por semana (últimas 10 semanas).');

  document.getElementById('chartCumplimientoMensual').innerHTML =
    renderLineChart(s.monthlyComplianceSeries, { color:'--blue' }) +
    legendNote('% promedio de cumplimiento de tu rutina, por mes (últimos 6 meses).');

  document.getElementById('chartGastoDiario').innerHTML =
    renderLineChart(s.spendSeries, { color:'--accent' }) +
    legendNote(`Gasto registrado en CLP · rango: ${rangeLabel}.`);

  const byCategory = s.spendByCategory.map(c => ({ label:c.label, value:c.value, color: CATEGORY_COLORS[c.key] }));
  document.getElementById('chartGastoCategoria').innerHTML =
    renderBarChart(byCategory) + legendNote(`Gasto por categoría (CLP) · rango: ${rangeLabel}.`);

  document.getElementById('chartEntrenamientosMes').innerHTML =
    renderBarChart(s.trainingByMonth) + legendNote('Entrenamientos completados por mes (últimos 6 meses).');

  document.getElementById('chartComidasCumplidas').innerHTML =
    renderBarChart(s.mealsWeeklySeries.map(w => ({ ...w, color:'--pink' }))) +
    legendNote('% de comidas cumplidas por semana (últimas 10 semanas).');
}
