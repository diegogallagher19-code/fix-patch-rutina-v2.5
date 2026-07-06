/* ================== js/ui/dashboard.js ================== */
import { state, saveState } from '../state.js';
import { TYPE_LABELS, todayISO, todayDayName, fmtCLP } from '../config.js';
import { WEATHER_ICON } from '../services/weatherService.js';
import * as mealService from '../services/mealService.js';
import * as progressService from '../services/progressService.js';
import * as achievementsService from '../services/achievementsService.js';
import * as notificationService from '../services/notificationService.js';
import * as motivationService from '../services/motivationService.js';
import { playSound, vibrate } from '../utils/feedback.js';
import { renderBudgetMini } from '../widgets/budgetWidget.js';
import { renderMotivationList } from '../widgets/motivationWidget.js';
import { renderHomeProgressSummary } from '../widgets/progressWidget.js';
import { spentInCategory, totalAllocated, totalSpentThisMonth, daysLeftInMonth } from './budget.js';

/** Mismo criterio que usa Estadísticas para "progreso de hoy": suma
 *  lo gastado en TODAS las categorías, hoy (ya prorrateado por
 *  spentInCategory, que filtra por mes calendario). */
function totalSpentTodayFn(){
  return Object.keys(state.budget.categories).reduce((s,k)=>s+spentInCategory(k), 0);
}

function priorityMark(p){
  if(p >= 5) return `<span class="priority-mark" title="Prioridad alta">🔴</span>`;
  if(p === 4) return `<span class="priority-mark" title="Prioridad media-alta">🟠</span>`;
  return '';
}

export function renderInicio(){
  const today = todayDayName();
  const allItems = state.schedule.filter(s=>s.dias.includes(today)).sort((a,b)=>a.time.localeCompare(b.time));
  const tasks = allItems.filter(i=>i.type!=='comida');
  const meals = allItems.filter(i=>i.type==='comida');
  const doneList = state.completed[todayISO()] || [];

  document.getElementById('hoyCount').textContent = (tasks.length - tasks.filter(i=>doneList.includes(i.id)).length) + ' pendientes';
  document.getElementById('hoyList').innerHTML = tasks.length ? tasks.map(i=>`
    <div class="task-row">
      <div class="check ${doneList.includes(i.id)?'done':''}" data-toggle="${i.id}"></div>
      <div style="flex:1;">
        <div class="t-title">${i.objetivo ? '🎯 ' : ''}${i.title}</div>
        <div class="t-meta">${i.time}${i.duracion ? ' · '+i.duracion+' min' : ''}</div>
      </div>
      ${priorityMark(i.prioridad)}
      <span class="badge ${i.type}">${TYPE_LABELS[i.type]}</span>
    </div>`).join('') : '<p class="empty">Sin actividades para hoy. Agrégalas en Agenda.</p>';

  const cat = state.budget.categories.alimentacion;
  const spent = spentInCategory('alimentacion');
  const remaining = cat.allocated - spent;
  const daily = remaining / daysLeftInMonth();
  const hasTrainingToday = mealService.todayHasTraining(state, today);
  const { bank, tier } = mealService.pickMealSuggestions(state.profile.dietText, daily, state.weather, hasTrainingToday);
  const weatherLine = state.weather ? `${WEATHER_ICON[state.weather.condition]||'🌤️'} ${state.weather.condition}, ${state.weather.temp}°C · ${state.weather.season}` : '';
  document.getElementById('mealSuggestion').innerHTML = `
    <p style="font-size:13px; color:var(--text-dim); margin-bottom:8px; white-space:pre-wrap;">${state.profile.dietText ? state.profile.dietText : 'Aún no describiste tu alimentación. Edítalo en Ajustes.'}</p>
    ${weatherLine ? `<p style="font-size:12px; color:var(--accent); margin-bottom:8px;">${weatherLine}</p>` : ''}
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-top:1px solid var(--line); border-bottom:1px solid var(--line); margin-bottom:10px;">
      <span style="font-size:13px; color:var(--text-dim);">Disponible hoy para comer</span>
      <b>${fmtCLP(daily)}</b>
    </div>
    <p style="font-size:12px; color:var(--text-dim); margin-bottom:6px;">Con ese presupuesto, el clima y tu situación, podrías preparar${tier}:</p>
    <ul style="margin:0; padding-left:18px; font-size:14px; line-height:1.7;">
      ${bank.map(s=>`<li>${s}</li>`).join('')}
    </ul>`;

  const weeklyBudget = cat.allocated / 4.33;
  const { items } = mealService.buildShoppingList(bank, weeklyBudget);
  document.getElementById('shoppingList').innerHTML = `
    <p class="section-title" style="margin:14px 0 6px;">🛒 Para comprar la próxima semana (≈ ${fmtCLP(weeklyBudget)})</p>
    <div class="shop-list">${items.map(it=>`<span class="shop-pill">${it}</span>`).join('')}</div>`;

  document.getElementById('mealChecklist').innerHTML = meals.length ? `
    <p class="section-title" style="margin:14px 0 8px;">Comidas de hoy</p>
    ${meals.map(i=>`
      <div class="task-row">
        <div class="check ${doneList.includes(i.id)?'done':''}" data-toggle="${i.id}"></div>
        <div style="flex:1;">
          <div class="t-title">${i.title}</div>
          <div class="t-meta">¿Comiste a la hora de hoy? · ${i.time}</div>
        </div>
      </div>`).join('')}
  ` : '<p class="empty">No tienes comidas en tu horario de hoy. Agrégalas en Agenda.</p>';

  document.querySelectorAll('[data-toggle]').forEach(el=>{
    el.onclick = ()=>{
      const id = el.dataset.toggle;
      const iso = todayISO();
      state.completed[iso] = state.completed[iso] || [];
      const idx = state.completed[iso].indexOf(id);
      const completingNow = idx === -1;
      if(idx>-1) state.completed[iso].splice(idx,1); else state.completed[iso].push(id);
      saveState();

      const s = state.settings || {};
      if(completingNow){
        playSound('tick', s.sound !== false);
        vibrate(12, s.vibration !== false);

        // Sistema de logros: revisa si esta acción acaba de desbloquear
        // algo y celébralo con sonido + vibración + notificación.
        const fresh = achievementsService.checkNewly(state);
        if(fresh.length){
          saveState();
          fresh.forEach(a => {
            playSound('achievement', s.sound !== false);
            vibrate([15,60,15], s.vibration !== false);
            notificationService.showInstantNotification(
              `${a.emoji} ¡Logro desbloqueado!`,
              a.label + ' — ' + a.desc,
              { sound:false, vibrate:false }
            );
          });
        }
      }

      renderInicio();
    };
  });

  document.getElementById('motivationArea').innerHTML =
    renderMotivationList(motivationService.getMotivationalMessages(state));

  const totalRem = state.budget.total - totalSpentThisMonth();
  const pct = state.budget.total ? Math.min(100, Math.round(totalSpentThisMonth()/state.budget.total*100)) : 0;
  document.getElementById('budgetMini').innerHTML = renderBudgetMini(totalRem, pct);

  const streakInfo = progressService.getStreakInfo(state);
  const breakdown = progressService.getTodayBreakdown(state, today, spentInCategory, totalAllocated, totalSpentTodayFn);
  const monthSummary = progressService.getMonthSummary(state);
  document.getElementById('progressMini').innerHTML = renderHomeProgressSummary({
    confirmed: streakInfo.confirmed,
    best: streakInfo.best,
    todayPct: breakdown.overall,
    tasksDone: monthSummary.tasksDone,
    trainingDone: monthSummary.trainingDone,
    spentLabel: fmtCLP(totalSpentThisMonth()),
  });
}
