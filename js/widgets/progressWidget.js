/* ================== js/widgets/progressWidget.js ==================
   Panel de progreso por categorías, estilo:
     ██████████░░ 84%  ✔ Rutina
     ████████░░░ 76%   🍽 Alimentación
     ███████████ 92%   🥊 Entrenamiento
     ███████░░░░ 61%   💰 Presupuesto
*/
import { renderProgressRow } from '../utils/charts.js';

export function renderProgressPanel(breakdown){
  return `
    <div class="progress-panel">
      ${renderProgressRow({ icon:'✔', label:'Rutina', pct: breakdown.rutina, color:'var(--accent)' })}
      ${renderProgressRow({ icon:'🍽', label:'Alimentación', pct: breakdown.comidas, color:'var(--green)' })}
      ${renderProgressRow({ icon:'🥊', label:'Entrenamiento', pct: breakdown.entrenamiento, color:'var(--pink)' })}
      ${renderProgressRow({ icon:'💰', label:'Presupuesto', pct: breakdown.presupuesto, color:'var(--blue)' })}
    </div>`;
}

export function mountProgressPanel(elId, breakdown){
  const el = document.getElementById(elId);
  if(el) el.innerHTML = renderProgressPanel(breakdown);
}

/** Resumen rápido de Inicio: racha actual + mejor, progreso de hoy
 *  (barra) y objetivos/entrenos/gastado del mes calendario en curso.
 *  data = { confirmed, best, todayPct, tasksDone, trainingDone, spentLabel } */
export function renderHomeProgressSummary(data){
  return `
    <div class="progress-summary-head">
      <span>🔥 Racha actual: <b>${data.confirmed} días</b></span>
      <span class="dim">Mejor: ${data.best}</span>
    </div>
    <div class="progress-summary-row"><span>Progreso de hoy</span><b style="color:var(--text);">${data.todayPct}%</b></div>
    <div class="progress-bar" style="margin-bottom:14px;"><div class="progress-fill" style="width:${data.todayPct}%"></div></div>
    <div class="stat-row">
      <div class="stat-box"><div class="num">${data.tasksDone}</div><div class="lb">Objetivos</div></div>
      <div class="stat-box"><div class="num">${data.trainingDone}</div><div class="lb">Entrenos</div></div>
      <div class="stat-box"><div class="num">${data.spentLabel}</div><div class="lb">Gastado</div></div>
    </div>`;
}
