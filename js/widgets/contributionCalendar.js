/* ================== js/widgets/contributionCalendar.js ==================
   V2.3.1 · Calendario de contribuciones.

   El widget más importante de la v2.3: una grilla estilo GitHub donde
   cada cuadrito es un día, coloreado según cuánto de la rutina de ESE
   día se cumplió:

     ⚫ sin actividad   🟤 25%   🟠 50%   🟡 75%   🟢 100%

   Solo devuelve HTML (renderContributionCalendarCard) + una función de
   montaje (initContributionCalendar) que engancha el tap sobre cada
   día y deja la grilla scrolleada hasta "hoy". Toda la matemática vive
   en progressService.js — acá solo se pinta. */

import { state } from '../state.js';
import * as progressService from '../services/progressService.js';

const DAY_LABELS = ['L','','X','','V','','']; // Lunes, Miércoles, Viernes (resto en blanco, como GitHub)
const MONTH_FMT = { month: 'short' };
const DAY_MONTH_FMT = { day: 'numeric', month: 'short' };

function fmtShort(iso){
  return new Date(iso + 'T00:00:00').toLocaleDateString('es-CL', DAY_MONTH_FMT);
}

function cellTitle(day){
  if(!day.total) return `${fmtShort(day.iso)} · sin rutina programada`;
  return `${fmtShort(day.iso)} · ${day.pct}% cumplido (${day.done}/${day.total})`;
}

function renderMonthRow(weeks){
  let lastMonth = null;
  return weeks.map(week => {
    const firstReal = week.find(Boolean);
    let text = '';
    if(firstReal){
      const month = new Date(firstReal.iso + 'T00:00:00').getMonth();
      if(month !== lastMonth){ text = new Date(firstReal.iso + 'T00:00:00').toLocaleDateString('es-CL', MONTH_FMT); lastMonth = month; }
    }
    return `<span class="contrib-month-label">${text}</span>`;
  }).join('');
}

function renderWeeksGrid(weeks, todayIso){
  return weeks.map(week => `
    <div class="contrib-week">
      ${week.map(day => {
        if(!day) return `<span class="contrib-cell empty"></span>`;
        const isToday = day.iso === todayIso ? ' today' : '';
        return `<span class="contrib-cell${isToday}" data-level="${day.level}" data-iso="${day.iso}" title="${cellTitle(day)}"></span>`;
      }).join('')}
    </div>`).join('');
}

function renderDetailLine(day){
  if(!day) return 'Toca un día para ver el detalle.';
  if(!day.total) return `📅 ${fmtShort(day.iso)} · sin rutina programada ese día.`;
  const emoji = ['⚫','🟤','🟠','🟡','🟢'][day.level];
  return `📅 ${fmtShort(day.iso)} · ${emoji} ${day.pct}% cumplido (${day.done}/${day.total} tareas).`;
}

/** Devuelve el HTML completo de la tarjeta, listo para insertar con
 *  innerHTML. Después de insertarlo, llamar a initContributionCalendar(). */
export function renderContributionCalendarCard(days = 371){
  const data = progressService.getContributionData(state, days);
  const weeks = progressService.groupIntoWeeks(data);
  const insights = progressService.getContributionInsights(data);
  const todayIso = data[data.length-1].iso;
  const activePct = insights.totalDays ? Math.round(insights.activeDays/insights.totalDays*100) : 0;

  const bestWeekLine = insights.bestWeek
    ? `🏆 Mejor semana: <b>${fmtShort(insights.bestWeek.startIso)} – ${fmtShort(insights.bestWeek.endIso)}</b> (${insights.bestWeek.avg}% promedio).`
    : null;
  const lastBreakLine = insights.lastBreak
    ? `💔 Última racha rota el <b>${fmtShort(insights.lastBreak.brokenIso)}</b>, venías de ${insights.lastBreak.previousRun} días perfectos.`
    : `💪 Nunca has roto una racha de 2+ días perfectos. ¡Sigue así!`;

  return `
  <div class="card contrib-card">
    <div class="card-head"><h3>🗓️ Calendario de contribuciones</h3></div>

    <div class="contrib-stats-row">
      <div class="contrib-chip"><b>${insights.activeDays}/${insights.totalDays}</b>días activos (${activePct}%)</div>
      <div class="contrib-chip"><b>${insights.perfectDays}</b>días perfectos</div>
      <div class="contrib-chip"><b>${progressService.computeStreak(state)}</b>racha actual</div>
    </div>

    <div class="contrib-scroll" id="contribScroll">
      <div class="contrib-inner">
        <div class="contrib-daylabels">${DAY_LABELS.map(l=>`<span>${l}</span>`).join('')}</div>
        <div class="contrib-grid-col">
          <div class="contrib-months">${renderMonthRow(weeks)}</div>
          <div class="contrib-weeks" id="contribWeeks">${renderWeeksGrid(weeks, todayIso)}</div>
        </div>
      </div>
    </div>

    <div class="contrib-legend">
      Menos
      <span class="contrib-cell" data-level="0"></span>
      <span class="contrib-cell" data-level="1"></span>
      <span class="contrib-cell" data-level="2"></span>
      <span class="contrib-cell" data-level="3"></span>
      <span class="contrib-cell" data-level="4"></span>
      Más
    </div>

    <div class="contrib-detail" id="contribDetail">${renderDetailLine(data[data.length-1])}</div>
    <div class="contrib-insight">
      ${bestWeekLine ? bestWeekLine + '<br>' : ''}${lastBreakLine}
    </div>
  </div>`;
}

/** Engancha el tap sobre cada día + deja la grilla scrolleada hasta
 *  "hoy" (la columna más a la derecha). Llamar justo después de meter
 *  el HTML de renderContributionCalendarCard() en el DOM. */
export function initContributionCalendar(days = 371){
  const data = progressService.getContributionData(state, days);
  const byIso = Object.fromEntries(data.map(d => [d.iso, d]));

  const weeksEl = document.getElementById('contribWeeks');
  const detailEl = document.getElementById('contribDetail');
  const scrollEl = document.getElementById('contribScroll');
  if(!weeksEl || !detailEl || !scrollEl) return;

  weeksEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.contrib-cell[data-iso]');
    if(!cell) return;
    weeksEl.querySelectorAll('.contrib-cell.selected').forEach(c => c.classList.remove('selected'));
    cell.classList.add('selected');
    detailEl.textContent = renderDetailLine(byIso[cell.dataset.iso]);
  });

  // Arranca mostrando la semana más reciente (hoy), como GitHub.
  requestAnimationFrame(() => { scrollEl.scrollLeft = scrollEl.scrollWidth; });
}
