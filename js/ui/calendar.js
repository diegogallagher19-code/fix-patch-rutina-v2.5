/* ================== js/ui/calendar.js ==================
   Pantalla Agenda: el motor de planificación semanal. Cada ítem es
   un "objeto inteligente" autosuficiente (ver migración en state.js):
     { id, title, type, time, dias:[...], duracion, prioridad,
       repeticion, recordatorio, objetivo }
   Un mismo objeto puede vivir en varios días (dias:['Martes','Jueves'])
   en vez de repetirse en una fila por cada día. */
import { state, saveState } from '../state.js';
import { DAYS, TYPE_LABELS, TYPE_COLORS, DAY_FROM_JS, uid, todayISO } from '../config.js';
import { showModal, closeModal } from './modal.js';
import * as alarmService from '../services/alarmService.js';
import * as scheduleEditor from './scheduleEditor.js';

let currentDay = DAY_FROM_JS[new Date().getDay()];
let editingId = null;   // null = modal en modo "agregar"; si no, id que se está editando
let objetivoOn = false; // estado del switch "objetivo" del modal (no es un <input> real)

/* ================== V2.5.0 · Editor visual de rutinas ==================
   Dos formas de ver/editar la Agenda:
     - 'lista'  → la vista de siempre (tarjetas por día, sin cambios).
     - 'editor' → el editor visual nuevo (scheduleEditor.js): arrastrar
       para mover/duplicar/eliminar, y "Copiar día" para clonar todo un
       día hacia otros días (el equivalente de "copiar semana" en una
       app que no tiene semanas distintas, solo un horario recurrente).
   Dentro de 'editor' hay dos sub-vistas: 'dia' (línea de tiempo de un
   solo día, con arrastre) y 'semana' (grilla de los 7 días, de un
   vistazo, sin arrastre — para eso hay que tocar el bloque y editar
   desde el modal, que ahora también permite eliminar). */
let viewMode = 'editor';   // 'lista' | 'editor'
let editorMode = 'dia';    // 'dia' | 'semana' (solo aplica si viewMode==='editor')

function getMonday(d){
  const date=new Date(d); const day=date.getDay();
  const diff=date.getDate()-day+(day===0?-6:1);
  return new Date(date.setDate(diff));
}

function priorityMark(p){
  if(p >= 5) return ' 🔴';
  if(p === 4) return ' 🟠';
  return '';
}

export function renderWeekOverview(){
  const monday = getMonday(new Date());
  let html='';
  for(let i=0;i<7;i++){
    const d = new Date(monday); d.setDate(monday.getDate()+i);
    const iso = d.toISOString().slice(0,10);
    const dayName = DAY_FROM_JS[d.getDay()];
    const items = state.schedule.filter(s=>s.dias.includes(dayName));
    const done = (state.completed[iso]||[]).length;
    const pct = items.length ? Math.round(done/items.length*100) : 0;
    const isToday = iso===todayISO();
    const types = [...new Set(items.map(it=>it.type))];
    html += `
    <button class="week-day ${isToday?'today':''}" data-pickday="${dayName}">
      <span class="wd-label">${dayName.slice(0,3)}</span>
      <div class="ring" style="background:conic-gradient(var(--accent) ${pct*3.6}deg, var(--line) 0deg);"><span style="background:var(--bg-card-2); width:22px; height:22px; border-radius:50%; display:flex; align-items:center; justify-content:center;">${d.getDate()}</span></div>
      <div class="wd-dots">${types.map(t=>`<span style="background:${TYPE_COLORS[t]}"></span>`).join('') || '<span style="background:var(--line)"></span>'}</div>
    </button>`;
  }
  document.getElementById('weekRow').innerHTML = html;
  document.querySelectorAll('[data-pickday]').forEach(b=>{ b.onclick = ()=>{ currentDay = b.dataset.pickday; renderAgenda(); }; });
}

export function renderAgenda(){
  renderWeekOverview();
  renderViewToggle();
  renderEditorSubToolbar();

  const dayTabsEl = document.getElementById('dayTabs');
  const listEl = document.getElementById('agendaList');
  const editorEl = document.getElementById('scheduleEditorArea');

  // 'semana' no tiene un solo día seleccionado, así que los day-tabs
  // (que solo tienen sentido para 'lista' y para 'dia') se ocultan.
  const showDayTabs = viewMode==='lista' || (viewMode==='editor' && editorMode==='dia');
  dayTabsEl.classList.toggle('hidden', !showDayTabs);
  listEl.classList.toggle('hidden', viewMode!=='lista');
  editorEl.classList.toggle('hidden', viewMode!=='editor');

  if(showDayTabs){
    dayTabsEl.innerHTML = DAYS.map(d=>`<button class="day-tab ${d===currentDay?'active':''}" data-day="${d}">${d.slice(0,3)}</button>`).join('');
    dayTabsEl.querySelectorAll('.day-tab').forEach(t=>t.onclick=()=>{ currentDay=t.dataset.day; renderAgenda(); });
  }

  if(viewMode==='lista'){
    renderListaView(listEl);
  } else if(editorMode==='dia'){
    scheduleEditor.renderDayTimeline(editorEl, currentDay, { onEdit: openAgendaModal, onChange: renderAgenda });
  } else {
    scheduleEditor.renderWeekGrid(editorEl, { onEdit: openAgendaModal, onChange: renderAgenda });
  }
}

/** La tarjeta-por-ítem de siempre, sin ningún cambio de comportamiento. */
function renderListaView(listEl){
  const items = state.schedule.filter(s=>s.dias.includes(currentDay)).sort((a,b)=>a.time.localeCompare(b.time));
  listEl.innerHTML = items.length ? items.map(i=>`
    <div class="card agenda-item" data-edit="${i.id}" style="display:flex; align-items:center; gap:12px; cursor:pointer;">
      <div style="flex:1;">
        <div style="font-weight:700; font-size:14px;">${i.objetivo ? '🎯 ' : ''}${i.title}${priorityMark(i.prioridad)}</div>
        <div style="font-size:12px; color:var(--text-dim);">${i.time} · ${i.duracion} min${i.dias.length>1 ? ' · '+i.dias.map(d=>d.slice(0,3)).join('/') : ''}</div>
      </div>
      <span class="badge ${i.type}">${TYPE_LABELS[i.type]}</span>
      <button class="del-btn" data-del="${i.id}">✕</button>
    </div>`).join('') : '<p class="empty">No hay actividades este día. Toca + para agregar.</p>';

  listEl.querySelectorAll('[data-del]').forEach(b=>{
    b.onclick = (e) => {
      e.stopPropagation();
      state.schedule = state.schedule.filter(s=>s.id!==b.dataset.del);
      saveState(); alarmService.syncFromState(state); renderAgenda();
    };
  });
  listEl.querySelectorAll('[data-edit]').forEach(row=>{
    row.onclick = () => openAgendaModal(row.dataset.edit);
  });
}

/** Segmentado "📋 Lista / 🗓️ Editor visual", arriba del todo. */
function renderViewToggle(){
  const el = document.getElementById('agendaViewToggle');
  if(!el) return;
  el.querySelectorAll('.view-toggle-btn').forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.view===viewMode);
    btn.onclick = () => { viewMode = btn.dataset.view; renderAgenda(); };
  });
}

/** Segmentado "Día / Semana" + botón "Copiar día", solo visible en modo Editor. */
function renderEditorSubToolbar(){
  const wrap = document.getElementById('editorSubToolbar');
  if(!wrap) return;
  wrap.classList.toggle('hidden', viewMode!=='editor');
  wrap.querySelectorAll('.view-toggle-btn').forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.emode===editorMode);
    btn.onclick = () => { editorMode = btn.dataset.emode; renderAgenda(); };
  });
  const copyBtn = document.getElementById('copyDayBtn');
  if(copyBtn){
    copyBtn.classList.toggle('hidden', editorMode!=='dia');
    copyBtn.onclick = () => scheduleEditor.openCopyDaySheet(currentDay, { onChange: renderAgenda });
  }
}

/** Sin argumento: modal en modo "agregar" (día actual preseleccionado).
 *  Con un id de state.schedule: modal en modo "editar", precargado. */
export function openAgendaModal(editId){
  editingId = editId || null;
  const existing = editingId ? state.schedule.find(s=>s.id===editingId) : null;
  const selectedDias = existing ? existing.dias : [currentDay];
  objetivoOn = !!existing?.objetivo;

  const dayChips = DAYS.map(d=>`<button type="button" class="day-chip ${selectedDias.includes(d)?'active':''}" data-day="${d}">${d.slice(0,3)}</button>`).join('');

  showModal(`
    <h3>${editingId ? 'Editar actividad' : 'Agregar actividad'}</h3>
    <div class="ob-field"><label>Título</label><input id="mTitle" placeholder="Ej: Almuerzo, Muay Thai, Reunión" value="${existing ? existing.title.replace(/"/g,'&quot;') : ''}"></div>
    <div class="ob-field">
      <label>Días</label>
      <div class="day-picker" id="mDiasPicker">${dayChips}</div>
    </div>
    <div class="ob-grid">
      <div class="ob-field"><label>Hora</label><input id="mTime" type="time" value="${existing?.time || '08:00'}"></div>
      <div class="ob-field"><label>Duración (min)</label><input id="mDuracion" type="number" min="5" step="5" value="${existing?.duracion ?? 30}"></div>
    </div>
    <div class="ob-field"><label>Tipo</label>
      <select id="mType">
        <option value="actividad" ${(!existing || existing.type==='actividad')?'selected':''}>Actividad</option>
        <option value="comida" ${existing?.type==='comida'?'selected':''}>Comida</option>
        <option value="entrenamiento" ${existing?.type==='entrenamiento'?'selected':''}>Entrenamiento</option>
        <option value="trabajo" ${existing?.type==='trabajo'?'selected':''}>Trabajo</option>
      </select>
    </div>
    <div class="ob-grid">
      <div class="ob-field"><label>Prioridad</label>
        <select id="mPrioridad">
          <option value="1" ${existing?.prioridad===1?'selected':''}>1 · Muy baja</option>
          <option value="2" ${existing?.prioridad===2?'selected':''}>2 · Baja</option>
          <option value="3" ${(!existing || existing.prioridad===3)?'selected':''}>3 · Media</option>
          <option value="4" ${existing?.prioridad===4?'selected':''}>4 · Alta</option>
          <option value="5" ${existing?.prioridad===5?'selected':''}>5 · Muy alta</option>
        </select>
      </div>
      <div class="ob-field"><label>Recordatorio (min. antes)</label><input id="mRecordatorio" type="number" min="0" step="5" value="${existing?.recordatorio ?? 0}"></div>
    </div>
    <div class="toggle-row"><span>🎯 Marcar como objetivo</span><div class="switch ${objetivoOn?'on':''}" id="mObjetivoToggle"></div></div>
    ${editingId ? `<button class="btn btn-small" style="width:100%; background:rgba(255,107,107,.12); color:var(--red); margin-bottom:10px;" id="agendaDeleteBtn">🗑️ Eliminar actividad</button>` : ''}
    <div class="modal-actions">
      <button class="btn btn-ghost" id="agendaCancelBtn">Cancelar</button>
      <button class="btn btn-primary" id="agendaSaveBtn">${editingId ? 'Guardar cambios' : 'Agregar'}</button>
    </div>
  `);

  document.querySelectorAll('#mDiasPicker .day-chip').forEach(chip=>{
    chip.onclick = () => chip.classList.toggle('active');
  });
  document.getElementById('mObjetivoToggle').onclick = function(){
    objetivoOn = !objetivoOn;
    this.classList.toggle('on', objetivoOn);
  };
  // Al crear una tarea nueva, sugiere el recordatorio típico de
  // entrenamiento (el mismo que usaba el ajuste global antes de esto).
  // Si ya se está editando una tarea existente, no se pisa lo guardado.
  document.getElementById('mType').onchange = (e) => {
    if(editingId) return;
    document.getElementById('mRecordatorio').value = e.target.value === 'entrenamiento' ? (state.settings?.reminderLeadMinutes ?? 30) : 0;
  };
  document.getElementById('agendaCancelBtn').onclick = closeModal;
  document.getElementById('agendaSaveBtn').onclick = saveAgendaItem;
  const deleteBtn = document.getElementById('agendaDeleteBtn');
  if(deleteBtn) deleteBtn.onclick = deleteAgendaItem;
}

function deleteAgendaItem(){
  if(!editingId) return;
  state.schedule = state.schedule.filter(s=>s.id!==editingId);
  saveState();
  alarmService.syncFromState(state);
  closeModal();
  renderAgenda();
}

function saveAgendaItem(){
  const title = document.getElementById('mTitle').value.trim();
  const dias = Array.from(document.querySelectorAll('#mDiasPicker .day-chip.active')).map(c=>c.dataset.day);
  if(!title || !dias.length) return;

  const payload = {
    title,
    dias,
    time: document.getElementById('mTime').value,
    duracion: +document.getElementById('mDuracion').value || 30,
    type: document.getElementById('mType').value,
    prioridad: +document.getElementById('mPrioridad').value || 3,
    recordatorio: Math.max(0, +document.getElementById('mRecordatorio').value || 0),
    repeticion: 'weekly',
    objetivo: objetivoOn,
  };

  if(editingId){
    const idx = state.schedule.findIndex(s=>s.id===editingId);
    if(idx>-1) state.schedule[idx] = { ...state.schedule[idx], ...payload };
  } else {
    state.schedule.push({ id: uid(), ...payload });
  }
  saveState();
  alarmService.syncFromState(state);
  closeModal();
  renderAgenda();
}
