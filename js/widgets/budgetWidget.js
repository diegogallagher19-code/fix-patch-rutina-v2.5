/* ================== js/widgets/budgetWidget.js ==================
   Mini resumen de presupuesto + gráficos de torta para Inicio y Stats. */
import { renderPieChart, renderLegend, resolveColor } from '../utils/charts.js';
import { fmtCLP } from '../config.js';

/** Un color fijo por categoría, reutilizado en toda la app (torta de
 *  presupuesto acá y el gráfico de "gasto por categoría" en
 *  Estadísticas avanzadas) para que la misma categoría siempre se
 *  vea del mismo color. */
export const CATEGORY_COLORS = { alimentacion:'var(--green)', deudas:'var(--red)', hormiga:'var(--yellow)', extras:'var(--blue)' };

export function renderBudgetMini(totalRemaining, pctUsed){
  return `
    <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:6px;"><span>Restante este mes</span><b>${fmtCLP(totalRemaining)}</b></div>
    <div class="progress-bar"><div class="progress-fill ${pctUsed>90?'red':''}" style="width:${pctUsed}%"></div></div>`;
}

export function renderBudgetDistributionPie(categories){
  const data = Object.entries(categories).map(([k,c])=>({
    label: c.label,
    value: c.allocated || 0,
    valueLabel: fmtCLP(c.allocated || 0),
    color: resolveColor(CATEGORY_COLORS[k] || 'var(--accent)'),
  }));
  return renderPieChart(data) + renderLegend(data);
}

export function renderFoodUsagePie(spent, available){
  const data = [
    { label:'Usado', value: spent, valueLabel: fmtCLP(spent), color: resolveColor('var(--accent)') },
    { label:'Disponible', value: Math.max(0, available), valueLabel: fmtCLP(Math.max(0, available)), color: resolveColor('var(--line)') },
  ];
  return renderPieChart(data) + renderLegend(data);
}
