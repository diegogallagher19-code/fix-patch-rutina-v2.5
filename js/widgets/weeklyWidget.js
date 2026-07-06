/* ================== js/widgets/weeklyWidget.js ==================
   Gráfico de barras de cumplimiento (rutina / comidas / gasto) para
   los últimos N días. */
import { renderBarChart, legendNote } from '../utils/charts.js';

export function renderWeeklyBars(data, note){
  return renderBarChart(data) + (note ? legendNote(note) : '');
}

/** Barra simple de "últimos 30 días" usada en la pantalla de
 *  Estadísticas: una sola línea de progreso con el promedio. */
export function renderRangeAverage(label, pct){
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  return `
    <div class="range-average">
      <div class="prow-top"><span class="prow-label">${label}</span><span class="prow-pct">${safePct}%</span></div>
      <div class="progress-bar"><div class="progress-fill" style="width:${safePct}%"></div></div>
    </div>`;
}
