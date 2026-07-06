/* ================== js/ui/scheduleEditor.js ==================
   V2.5.0 · Editor visual de rutinas (tipo Google Calendar).

   Dos vistas, ambas leyendo/escribiendo directo sobre state.schedule
   (el mismo "objeto inteligente" { id, title, type, time, dias:[...],
   duracion, prioridad, repeticion, recordatorio, objetivo } que ya
   usaba calendar.js — este módulo no cambia el modelo de datos, solo
   agrega una forma visual de editarlo):

     - renderDayTimeline(container, day, ctx) → línea de tiempo vertical
       de UN día. Cada actividad es un bloque que se puede:
         · Arrastrar verticalmente  → cambia la hora (se guarda al soltar).
         · Arrastrar el tirador de abajo → cambia la duración.
         · Tocar (sin arrastrar)    → abre el modal completo de editar
           (mismo modal de siempre, con más detalle: tipo, prioridad,
           días, recordatorio — y ahora también un botón Eliminar).
         · Ícono 📄                 → duplica la actividad.
         · Ícono ✕                  → elimina (con "Deshacer" por 5s).

     - renderWeekGrid(container, ctx) → los 7 días en columnas, de un
       vistazo (como la vista semanal de Google Calendar). No tiene
       arrastre — es intencional: en una pantalla de teléfono, 7
       columnas angostas no dan suficiente margen para arrastrar entre
       días sin errores. Tocar un bloque abre el mismo modal completo,
       donde SÍ se puede cambiar de día con total precisión (chips de
       día, ya probados desde antes). El arrastre "grande" vive en la
       vista Día, que es donde de verdad hace falta (mover la hora).

   "Copiar semana": esta app no tiene semanas distintas, tiene UN
   horario recurrente (cada ítem vive en los días de `dias`). El
   equivalente útil de "copiar semana" acá es "copiar día" — clonar
   todas las actividades de un día hacia otro(s) día(s) — así que eso
   es lo que implementa openCopyDaySheet(). Por ejemplo: copiar Lunes
   (brazo) hacia Jueves si ambos días deberían quedar iguales. */

import { state, saveState } from '../state.js';
import { DAYS, TYPE_LABELS, TYPE_COLORS, uid, todayDayName } from '../config.js';
import { showModal, closeModal } from './modal.js';
import * as alarmService from '../services/alarmService.js';
import { playSound, vibrate } from '../utils/feedback.js';

/* ---- Constantes de layout (todas en px, sobre HOUR_HEIGHT) ---- */
const HOUR_HEIGHT = 56;      // alto de 1 hora en la línea de tiempo
const MIN_BLOCK_H = 30;      // alto mínimo de un bloque (para que se siga viendo/tocando bien)
const SNAP_MIN = 5;          // arrastrar/redimensionar siempre cae en múltiplos de 5 minutos
const DAY_GUTTER = 32;       // ancho de la columna de horas en vista Día
const WEEK_GUTTER = 22;      // ídem en vista Semana (más angosta, hay 7 columnas)

// Tinte de fondo por tipo — mismos valores rgba que ya usan los .badge
// de index.html, solo que como variables CSS para poder referenciarlos
// desde JS sin concatenar strings sobre un var() (eso no es válido CSS).
const TYPE_BG = {comida:'var(--comida-bg)', actividad:'var(--actividad-bg)', trabajo:'var(--trabajo-bg)', entrenamiento:'var(--entrenamiento-bg)'};

/* ================== Helpers de tiempo ================== */
function timeToMinutes(t){
  const [h,m] = (t||'00:00').split(':').map(Number);
  return (h||0)*60 + (m||0);
}
function minutesToTime(mins){
  mins = Math.max(0, Math.min(23*60+59, Math.round(mins)));
  const h = Math.floor(mins/60), m = mins%60;
  return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
}
function minutesToTop(mins){ return (mins/60) * HOUR_HEIGHT; }
function durationToHeight(mins){ return Math.max((mins/60) * HOUR_HEIGHT, MIN_BLOCK_H); }
function snapPx(px, pxPerSnap){ return Math.round(px/pxPerSnap) * pxPerSnap; }
function clamp(n, min, max){ return Math.max(min, Math.min(max, n)); }
function escapeHtml(str){
  return String(str==null?'':str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function priorityMarkSmall(p){
  if(p>=5) return ' 🔴';
  if(p===4) return ' 🟠';
  return '';
}

/* ================== Empaquetado de solapes ==================
   Si dos actividades se cruzan en horario, se muestran una al lado de
   la otra (como en Google Calendar) en vez de taparse. Algoritmo:
     1) agrupa en "clusters" de ítems que se solapan transitivamente
        (barriendo por hora de inicio; un cluster termina apenas hay
        un hueco donde ningún ítem anterior sigue activo);
     2) dentro de cada cluster, asigna columnas con un greedy clásico
        de interval scheduling (cada ítem va a la primera columna que
        ya esté libre a esa hora).
   Devuelve los mismos objetos con _col (0-based) y _cols (total de
   columnas de su cluster) agregados. */
function packDayItems(items){
  const sorted = [...items].sort((a,b)=> a.startMin-b.startMin || (b.endMin-b.startMin)-(a.endMin-a.startMin));
  const clusters = [];
  let current = [], currentEnd = -Infinity;
  sorted.forEach(it=>{
    if(current.length && it.startMin >= currentEnd){
      clusters.push(current);
      current = [];
      currentEnd = -Infinity;
    }
    current.push(it);
    currentEnd = Math.max(currentEnd, it.endMin);
  });
  if(current.length) clusters.push(current);

  const result = [];
  clusters.forEach(cluster=>{
    const colEnds = [];
    cluster.forEach(it=>{
      let placed = false;
      for(let c=0;c<colEnds.length;c++){
        if(colEnds[c] <= it.startMin){ it._col=c; colEnds[c]=it.endMin; placed=true; break; }
      }
      if(!placed){ it._col = colEnds.length; colEnds.push(it.endMin); }
    });
    cluster.forEach(it=>{ it._cols = colEnds.length; result.push(it); });
  });
  return result;
}

/* ================== Estado interno del módulo ==================
   Solo para: recordar el último render (re-dibujar en resize/orientación),
   preservar el scroll al re-renderizar por una edición, y hacer un
   pequeño "flash" visual sobre un bloque recién duplicado. */
let lastDayArgs = null;    // { container, day, ctx }
let lastWeekArgs = null;   // { container, ctx }
let lastRenderedDay = null;
let weekRenderedOnce = false;
let flashId = null;
let lastDeleted = null;    // { item, index } — para "Deshacer"
let resizeListenerAttached = false;
let resizeTimer = null;

function ensureResizeListener(){
  if(resizeListenerAttached) return;
  resizeListenerAttached = true;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if(lastDayArgs) renderDayTimeline(lastDayArgs.container, lastDayArgs.day, lastDayArgs.ctx);
      else if(lastWeekArgs) renderWeekGrid(lastWeekArgs.container, lastWeekArgs.ctx);
    }, 200);
  });
}

function commitChange(ctx){
  saveState();
  alarmService.syncFromState(state);
  vibrate(15, state.settings?.vibration !== false);
  ctx.onChange();
}

/* ================== Vista Día: línea de tiempo con arrastre ================== */
export function renderDayTimeline(container, day, ctx){
  lastDayArgs = { container, day, ctx };
  lastWeekArgs = null;
  ensureResizeListener();

  const prevScrollEl = container.querySelector('.tl-scroll');
  const preserveScroll = (lastRenderedDay===day && prevScrollEl) ? prevScrollEl.scrollTop : null;
  lastRenderedDay = day;

  const rawItems = state.schedule.filter(s=>s.dias.includes(day));
  const items = packDayItems(rawItems.map(it=>({...it, startMin:timeToMinutes(it.time), endMin:timeToMinutes(it.time)+Math.max(it.duracion||0,1)})));

  const trackWidth = container.clientWidth || 320;
  const avail = Math.max(trackWidth - DAY_GUTTER - 8, 60);

  let blocksHtml = '';
  items.forEach(it=>{
    const colWidth = avail / it._cols;
    const left = DAY_GUTTER + 4 + it._col*colWidth;
    const width = Math.max(colWidth - 4, 54);
    const isFlash = it.id===flashId;
    if(isFlash) flashId = null;
    const endTime = minutesToTime(it.startMin + it.duracion);
    blocksHtml += `
    <div class="tl-block ${isFlash?'tl-highlight':''}" data-block-id="${it.id}" style="top:${minutesToTop(it.startMin)}px; left:${left}px; width:${width}px; height:${durationToHeight(it.duracion)}px; background:${TYPE_BG[it.type]||'var(--bg-card-2)'}; border-left:3px solid ${TYPE_COLORS[it.type]||'var(--line)'};">
      <div class="tl-icons">
        <button type="button" class="tl-icon-btn" data-dup-id="${it.id}" aria-label="Duplicar" title="Duplicar">📄</button>
        <button type="button" class="tl-icon-btn" data-del-id="${it.id}" aria-label="Eliminar" title="Eliminar">✕</button>
      </div>
      <div class="tl-block-title">${it.objetivo?'🎯 ':''}${escapeHtml(it.title)}${priorityMarkSmall(it.prioridad)}</div>
      <div class="tl-block-time">${it.time}–${endTime}</div>
      <div class="tl-resize-handle" data-resize-id="${it.id}"><span></span></div>
    </div>`;
  });

  let hourLinesHtml = '', hourLabelsHtml = '';
  for(let h=0; h<=24; h++){
    hourLinesHtml += `<div class="tl-hour-line" style="top:${h*HOUR_HEIGHT}px;"></div>`;
    if(h<24) hourLabelsHtml += `<div class="tl-hour-label" style="top:${h*HOUR_HEIGHT-7}px; width:${DAY_GUTTER}px;">${String(h).padStart(2,'0')}</div>`;
  }
  const isToday = day===todayDayName();
  let nowLineHtml = '';
  if(isToday){
    const now = new Date();
    const top = minutesToTop(now.getHours()*60+now.getMinutes());
    nowLineHtml = `<div class="tl-now-line" style="top:${top}px; left:${DAY_GUTTER}px;"></div><div class="tl-now-dot" style="top:${top-4}px; left:${DAY_GUTTER-4}px;"></div>`;
  }

  container.innerHTML = `
    ${items.length===0 ? '<p class="empty" style="margin-bottom:8px;">Nada agendado este día todavía. Toca ＋ para agregar la primera actividad, o usa "Copiar día" para traer el horario de otro día.</p>' : ''}
    <div class="tl-scroll">
      <div class="tl-track" style="height:${24*HOUR_HEIGHT}px;">
        ${hourLinesHtml}
        ${hourLabelsHtml}
        ${nowLineHtml}
        ${blocksHtml}
      </div>
    </div>
  `;

  const scrollEl = container.querySelector('.tl-scroll');
  if(preserveScroll!==null){
    scrollEl.scrollTop = preserveScroll;
  } else {
    const starts = rawItems.map(it=>timeToMinutes(it.time));
    const earliest = starts.length ? Math.min(...starts) : 6*60;
    scrollEl.scrollTop = Math.max(0, minutesToTop(earliest) - HOUR_HEIGHT);
  }

  attachDayInteractions(container, items, ctx);
}

function attachDayInteractions(container, items, ctx){
  const byId = new Map(items.map(it=>[it.id, it]));

  container.querySelectorAll('.tl-block').forEach(blockEl=>{
    const item = byId.get(blockEl.dataset.blockId);
    if(!item) return;
    attachBlockDrag(blockEl, item, ctx);

    const dupBtn = blockEl.querySelector('[data-dup-id]');
    if(dupBtn) dupBtn.addEventListener('click', (e)=>{ e.stopPropagation(); duplicateItem(item, ctx); });

    const delBtn = blockEl.querySelector('[data-del-id]');
    if(delBtn) delBtn.addEventListener('click', (e)=>{ e.stopPropagation(); deleteItemWithUndo(item, ctx); });

    const handle = blockEl.querySelector('.tl-resize-handle');
    if(handle) attachBlockResize(handle, blockEl, item, ctx);
  });
}

/** Arrastre vertical = mover la hora. Si no hubo arrastre real (solo un
 *  toque), se interpreta como "editar" y abre el modal completo. */
function attachBlockDrag(blockEl, item, ctx){
  let pointerId = null, startY = 0, startTop = 0, moved = false;
  const maxTopPx = minutesToTop(Math.max(0, 24*60 - item.duracion));
  const pxPerSnap = HOUR_HEIGHT * SNAP_MIN / 60;

  blockEl.addEventListener('pointerdown', (e)=>{
    if(e.target.closest('.tl-resize-handle') || e.target.closest('.tl-icon-btn')) return;
    pointerId = e.pointerId;
    startY = e.clientY;
    startTop = parseFloat(blockEl.style.top) || 0;
    moved = false;
    blockEl.setPointerCapture(pointerId);
    blockEl.classList.add('dragging');
  });
  blockEl.addEventListener('pointermove', (e)=>{
    if(e.pointerId!==pointerId) return;
    const dy = e.clientY - startY;
    if(Math.abs(dy) > 4) moved = true;
    const snapped = clamp(snapPx(startTop+dy, pxPerSnap), 0, maxTopPx);
    blockEl.style.top = snapped + 'px';
  });
  blockEl.addEventListener('pointerup', (e)=>{
    if(e.pointerId!==pointerId) return;
    blockEl.releasePointerCapture(pointerId);
    blockEl.classList.remove('dragging');
    if(moved){
      const newTop = parseFloat(blockEl.style.top) || 0;
      item.time = minutesToTime((newTop/HOUR_HEIGHT)*60);
      commitChange(ctx);
    } else {
      ctx.onEdit(item.id);
    }
    pointerId = null;
  });
  blockEl.addEventListener('pointercancel', ()=>{ blockEl.classList.remove('dragging'); pointerId=null; });
}

/** Arrastre del tirador inferior = cambiar la duración.
 *  Importante: la altura RENDERIZADA de un bloque corto está inflada a
 *  MIN_BLOCK_H para que se siga viendo/tocando bien (ver durationToHeight),
 *  pero esa altura visual NO es la duración real. Si el arrastre usara esa
 *  altura inflada como punto de partida, tocar el tirador de una actividad
 *  de 5 minutos sin mover el dedo la habría "redondeado" a ~30 minutos. Por
 *  eso acá el punto de partida se calcula desde item.duracion directamente,
 *  y el piso durante el arrastre es el mínimo real (SNAP_MIN), no el piso
 *  visual de lectura. */
function attachBlockResize(handleEl, blockEl, item, ctx){
  let pointerId = null, startY = 0, startHeight = 0;
  const pxPerSnap = HOUR_HEIGHT * SNAP_MIN / 60;
  const trueMinHeightPx = pxPerSnap; // SNAP_MIN minutos, no el piso visual MIN_BLOCK_H
  const startMinutes = timeToMinutes(item.time);
  const maxHeightPx = minutesToTop(Math.max(SNAP_MIN, 24*60 - startMinutes));

  handleEl.addEventListener('pointerdown', (e)=>{
    e.stopPropagation();
    pointerId = e.pointerId;
    startY = e.clientY;
    startHeight = (item.duracion/60) * HOUR_HEIGHT; // duración real, no la altura visual rellenada
    handleEl.setPointerCapture(pointerId);
    blockEl.classList.add('resizing');
  });
  handleEl.addEventListener('pointermove', (e)=>{
    if(e.pointerId!==pointerId) return;
    const dy = e.clientY - startY;
    const effectiveMin = Math.min(trueMinHeightPx, maxHeightPx);
    const snapped = clamp(snapPx(startHeight+dy, pxPerSnap), effectiveMin, maxHeightPx);
    blockEl.style.height = snapped + 'px';
  });
  handleEl.addEventListener('pointerup', (e)=>{
    if(e.pointerId!==pointerId) return;
    handleEl.releasePointerCapture(pointerId);
    blockEl.classList.remove('resizing');
    const finalHeight = parseFloat(blockEl.style.height) || trueMinHeightPx;
    let mins = Math.round((finalHeight/HOUR_HEIGHT)*60);
    mins = Math.max(SNAP_MIN, Math.round(mins/SNAP_MIN)*SNAP_MIN);
    mins = Math.min(mins, Math.max(SNAP_MIN, 24*60 - startMinutes)); // nunca cruzar medianoche
    item.duracion = mins;
    commitChange(ctx);
    pointerId = null;
  });
  handleEl.addEventListener('pointercancel', ()=>{ blockEl.classList.remove('resizing'); pointerId=null; });
}

function duplicateItem(item, ctx){
  const newId = uid();
  let newStart = timeToMinutes(item.time) + item.duracion + 5;
  if(newStart + item.duracion > 24*60){
    newStart = Math.max(0, timeToMinutes(item.time) - item.duracion - 5);
  }
  const clone = { ...item, id:newId, time:minutesToTime(newStart) };
  const idx = state.schedule.findIndex(s=>s.id===item.id);
  if(idx===-1) state.schedule.push(clone);
  else state.schedule.splice(idx+1, 0, clone);
  flashId = newId;
  playSound('tick', state.settings?.sound !== false);
  commitChange(ctx);
}

function deleteItemWithUndo(item, ctx){
  const idx = state.schedule.findIndex(s=>s.id===item.id);
  if(idx===-1) return;
  lastDeleted = { item: state.schedule[idx], index: idx };
  state.schedule.splice(idx, 1);
  commitChange(ctx);
  showUndoToast(item.title, ctx);
}

function showUndoToast(title, ctx){
  const old = document.querySelector('.tl-toast');
  if(old) old.remove();
  const toast = document.createElement('div');
  toast.className = 'tl-toast';
  toast.innerHTML = `<span>🗑️ "${escapeHtml(title)}" eliminado</span><button type="button" class="tl-toast-undo">Deshacer</button>`;
  document.body.appendChild(toast);
  const timer = setTimeout(()=>toast.remove(), 5000);
  toast.querySelector('.tl-toast-undo').onclick = () => {
    clearTimeout(timer);
    toast.remove();
    if(lastDeleted){
      state.schedule.splice(Math.min(lastDeleted.index, state.schedule.length), 0, lastDeleted.item);
      lastDeleted = null;
      commitChange(ctx);
    }
  };
}

/* ================== Vista Semana: grilla de un vistazo ================== */
export function renderWeekGrid(container, ctx){
  lastWeekArgs = { container, ctx };
  lastDayArgs = null;
  ensureResizeListener();

  const prevScrollEl = container.querySelector('.wk-scroll');
  const preserveScroll = (weekRenderedOnce && prevScrollEl) ? prevScrollEl.scrollTop : null;
  weekRenderedOnce = true;

  const trackWidth = container.clientWidth || 320;
  const colWidth = Math.max((trackWidth - WEEK_GUTTER) / 7, 30);

  const headerHtml = `<div class="wk-header"><div class="wk-header-gutter" style="width:${WEEK_GUTTER}px;"></div>${DAYS.map(d=>`<div class="wk-header-day" style="width:${colWidth}px;">${d.slice(0,3)}</div>`).join('')}</div>`;

  let hourLinesHtml = '', hourLabelsHtml = '';
  for(let h=0; h<=24; h++){
    hourLinesHtml += `<div class="tl-hour-line" style="top:${h*HOUR_HEIGHT}px;"></div>`;
    if(h<24 && h%3===0) hourLabelsHtml += `<div class="tl-hour-label" style="top:${h*HOUR_HEIGHT-7}px; width:${WEEK_GUTTER}px; font-size:9px;">${String(h).padStart(2,'0')}</div>`;
  }

  const today = todayDayName();
  const todayIdx = DAYS.indexOf(today);
  let nowLineHtml = '';
  if(todayIdx>-1){
    const now = new Date();
    const top = minutesToTop(now.getHours()*60+now.getMinutes());
    const dotLeft = WEEK_GUTTER + todayIdx*colWidth + colWidth/2;
    nowLineHtml = `<div class="tl-now-line" style="top:${top}px; left:${WEEK_GUTTER}px;"></div><div class="tl-now-dot" style="top:${top-4}px; left:${dotLeft-4}px;"></div>`;
  }

  let blocksHtml = '';
  DAYS.forEach((day, dayIdx)=>{
    const rawItems = state.schedule.filter(s=>s.dias.includes(day));
    const items = packDayItems(rawItems.map(it=>({...it, startMin:timeToMinutes(it.time), endMin:timeToMinutes(it.time)+Math.max(it.duracion||0,1)})));
    items.forEach(it=>{
      const colInner = colWidth / it._cols;
      const left = WEEK_GUTTER + dayIdx*colWidth + it._col*colInner;
      const width = Math.max(colInner - 2, 16);
      blocksHtml += `
      <div class="wk-block" data-block-id="${it.id}" style="top:${minutesToTop(it.startMin)}px; left:${left}px; width:${width}px; height:${durationToHeight(it.duracion)}px; background:${TYPE_BG[it.type]||'var(--bg-card-2)'}; border-left:2px solid ${TYPE_COLORS[it.type]||'var(--line)'};" title="${escapeHtml(it.title)} · ${it.time}–${minutesToTime(it.startMin+it.duracion)}">
        <span class="wk-block-label">${escapeHtml(it.title)}</span>
      </div>`;
    });
  });

  container.innerHTML = `
    <div class="wk-wrap">
      ${headerHtml}
      <div class="wk-scroll">
        <div class="wk-track" style="height:${24*HOUR_HEIGHT}px;">
          ${hourLinesHtml}${hourLabelsHtml}${nowLineHtml}${blocksHtml}
        </div>
      </div>
    </div>
    <p style="font-size:11.5px; color:var(--text-dim); margin-top:8px;">Toca una actividad para editarla o cambiarla de día. En esta vista no se arrastra — para mover con el dedo, usa la vista Día.</p>
  `;

  const scrollEl = container.querySelector('.wk-scroll');
  scrollEl.scrollTop = preserveScroll!==null ? preserveScroll : Math.max(0, 6*HOUR_HEIGHT - HOUR_HEIGHT);

  container.querySelectorAll('.wk-block').forEach(el=>{
    el.addEventListener('click', ()=> ctx.onEdit(el.dataset.blockId));
  });
}

/* ================== "Copiar día" (el equivalente de "copiar semana") ================== */
export function openCopyDaySheet(sourceDay, ctx){
  const selectedTargets = new Set();
  let mode = 'reemplazar'; // 'reemplazar' | 'agregar'

  function countFor(day){ return state.schedule.filter(s=>s.dias.includes(day)).length; }

  function render(){
    if(countFor(sourceDay)===0){
      showModal(`
        <h3>🔁 Copiar ${sourceDay}</h3>
        <p style="font-size:13px; color:var(--text-dim);">${sourceDay} todavía no tiene actividades para copiar. Agrega algo primero con el botón ＋.</p>
        <div class="modal-actions"><button class="btn btn-primary" id="copyDayOkBtn">Entendido</button></div>
      `);
      const okBtn = document.getElementById('copyDayOkBtn');
      if(okBtn) okBtn.onclick = closeModal;
      return;
    }
    const chips = DAYS.filter(d=>d!==sourceDay).map(d=>`<button type="button" class="day-chip ${selectedTargets.has(d)?'active':''}" data-copy-day="${d}">${d.slice(0,3)} <small style="opacity:.7;">(${countFor(d)})</small></button>`).join('');
    showModal(`
      <h3>🔁 Copiar ${sourceDay}</h3>
      <p style="font-size:13px; color:var(--text-dim); margin-bottom:14px;">${sourceDay} tiene ${countFor(sourceDay)} actividad(es). Elige a qué día(s) copiarlas — el equivalente de "copiar semana" acá, ya que el horario se repite igual cada semana.</p>
      <div class="ob-field">
        <label>Copiar a</label>
        <div class="day-picker" id="copyDayPicker">${chips}</div>
      </div>
      <div class="ob-field">
        <label>Si el día de destino ya tiene actividades</label>
        <div class="day-picker">
          <button type="button" class="day-chip ${mode==='reemplazar'?'active':''}" data-copy-mode="reemplazar">Reemplazar</button>
          <button type="button" class="day-chip ${mode==='agregar'?'active':''}" data-copy-mode="agregar">Agregar igual</button>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" id="copyDayCancelBtn">Cancelar</button>
        <button class="btn btn-primary" id="copyDayConfirmBtn">Copiar</button>
      </div>
    `);
    document.querySelectorAll('#copyDayPicker [data-copy-day]').forEach(chip=>{
      chip.onclick = () => {
        const d = chip.dataset.copyDay;
        if(selectedTargets.has(d)) selectedTargets.delete(d); else selectedTargets.add(d);
        render();
      };
    });
    document.querySelectorAll('[data-copy-mode]').forEach(chip=>{
      chip.onclick = () => { mode = chip.dataset.copyMode; render(); };
    });
    const cancelBtn = document.getElementById('copyDayCancelBtn');
    if(cancelBtn) cancelBtn.onclick = closeModal;
    const confirmBtn = document.getElementById('copyDayConfirmBtn');
    if(confirmBtn) confirmBtn.onclick = confirm_;
  }

  function confirm_(){
    if(!selectedTargets.size){ alert('Elige al menos un día de destino.'); return; }
    const targets = [...selectedTargets];
    if(mode==='reemplazar'){
      const affected = targets.filter(d=>countFor(d)>0);
      if(affected.length && !confirm(`Esto reemplazará las actividades actuales de ${affected.join(', ')} con una copia de ${sourceDay}. ¿Continuar?`)) return;
    }
    copyDayTo(sourceDay, targets, mode);
    closeModal();
    ctx.onChange();
  }

  render();
}

function copyDayTo(sourceDay, targetDays, mode){
  const sourceItems = state.schedule.filter(s=>s.dias.includes(sourceDay));
  targetDays.forEach(targetDay=>{
    if(mode==='reemplazar'){
      state.schedule.forEach(s=>{
        if(s.dias.includes(targetDay)) s.dias = s.dias.filter(d=>d!==targetDay);
      });
      state.schedule = state.schedule.filter(s=>s.dias.length>0);
    }
    sourceItems.forEach(s=>{
      state.schedule.push({ ...s, id: uid(), dias: [targetDay] });
    });
  });
  saveState();
  alarmService.syncFromState(state);
  vibrate(20, state.settings?.vibration !== false);
}
