/* ================== js/ui/advancedSettings.js ==================
   Pantalla "Configuración avanzada": todo lo que vive en
   state.settings (ver DEFAULT_SETTINGS en config.js) — tema, sonido,
   vibración, horarios, objetivos, presupuesto, recordatorios — más el
   panel de la PWA (versión instalada, buscar actualizaciones, limpieza
   de caché). */
import { state, saveState } from '../state.js';
import * as alarmService from '../services/alarmService.js';
import * as pwaService from '../services/pwaService.js';
import { applyTheme } from '../utils/theme.js';
import { playSound, vibrate } from '../utils/feedback.js';

export function renderAvanzado(){
  renderThemeArea();
  renderFeedbackArea();
  renderSchedulesArea();
  renderGoalsArea();
  renderBudgetAlertArea();
  renderRemindersArea();
  renderPwaArea();
}

function persist(resync){
  saveState();
  if(resync && state.profile.notifEnabled) alarmService.syncFromState(state);
}

/* ---- Tema ---- */
function renderThemeArea(){
  const el = document.getElementById('advThemeArea');
  if(!el) return;
  const options = [['dark','🌙 Oscuro'], ['light','☀️ Claro'], ['auto','🔄 Automático']];
  el.innerHTML = `<div style="display:flex; flex-wrap:wrap; gap:8px;">${options.map(([val,label]) => `
    <button class="btn ${state.settings.theme===val?'btn-primary':'btn-ghost'} btn-small" data-theme-opt="${val}">${label}</button>`).join('')}</div>
    <p style="font-size:12px; color:var(--text-dim); margin-top:10px;">Automático sigue el modo claro/oscuro de tu teléfono.</p>`;
  el.querySelectorAll('[data-theme-opt]').forEach(b=>{
    b.onclick = () => {
      state.settings.theme = b.dataset.themeOpt;
      persist(false);
      applyTheme(state.settings.theme);
      renderThemeArea();
    };
  });
}

/* ---- Sonido / vibración ---- */
function renderFeedbackArea(){
  const el = document.getElementById('advFeedbackArea');
  if(!el) return;
  el.innerHTML = `
    <div class="toggle-row"><span>🔊 Sonido</span><div class="switch ${state.settings.sound?'on':''}" id="advSoundToggle"></div></div>
    <div class="toggle-row" style="margin-bottom:0;"><span>📳 Vibración</span><div class="switch ${state.settings.vibration?'on':''}" id="advVibrationToggle"></div></div>`;
  document.getElementById('advSoundToggle').onclick = () => {
    state.settings.sound = !state.settings.sound;
    persist(false);
    if(state.settings.sound) playSound('tick', true);
    renderFeedbackArea();
  };
  document.getElementById('advVibrationToggle').onclick = () => {
    state.settings.vibration = !state.settings.vibration;
    persist(false);
    if(state.settings.vibration) vibrate(15, true);
    renderFeedbackArea();
  };
}

/* ---- Horarios ---- */
function renderSchedulesArea(){
  const el = document.getElementById('advSchedulesArea');
  if(!el) return;
  el.innerHTML = `
    <div class="ob-field"><label>Avisar entrenamiento con anticipación (minutos)</label>
      <input type="number" min="5" max="120" step="5" id="advLeadMinutes" value="${state.settings.reminderLeadMinutes}"></div>
    <div class="ob-grid">
      <div class="ob-field"><label>No molestar desde</label><input type="time" id="advQuietStart" value="${state.settings.quietStart||''}"></div>
      <div class="ob-field"><label>hasta</label><input type="time" id="advQuietEnd" value="${state.settings.quietEnd||''}"></div>
    </div>
    <p style="font-size:12px; color:var(--text-dim);">Deja ambos campos vacíos para desactivar el horario silencioso. Mientras esté activo, no se disparan notificaciones (aunque sí se guarda tu progreso).</p>`;
  document.getElementById('advLeadMinutes').addEventListener('change', (e)=>{
    state.settings.reminderLeadMinutes = Math.max(5, Number(e.target.value)||30);
    persist(true);
  });
  document.getElementById('advQuietStart').addEventListener('change', (e)=>{ state.settings.quietStart = e.target.value; persist(false); });
  document.getElementById('advQuietEnd').addEventListener('change', (e)=>{ state.settings.quietEnd = e.target.value; persist(false); });
}

/* ---- Objetivos ---- */
function renderGoalsArea(){
  const el = document.getElementById('advGoalsArea');
  if(!el) return;
  el.innerHTML = `
    <div class="ob-field"><label>Meta semanal de cumplimiento: <b id="advGoalValue">${state.settings.weeklyGoalPct}%</b></label>
      <input type="range" min="50" max="100" step="5" id="advGoalRange" value="${state.settings.weeklyGoalPct}"></div>
    <p style="font-size:12px; color:var(--text-dim);">Se usa en Estadísticas y en el logro "Meta semanal".</p>`;
  const range = document.getElementById('advGoalRange');
  range.addEventListener('input', ()=>{ document.getElementById('advGoalValue').textContent = range.value+'%'; });
  range.addEventListener('change', ()=>{ state.settings.weeklyGoalPct = Number(range.value); persist(false); });
}

/* ---- Presupuesto ---- */
function renderBudgetAlertArea(){
  const el = document.getElementById('advBudgetArea');
  if(!el) return;
  el.innerHTML = `
    <div class="ob-field"><label>Avisarme al gastar más de: <b id="advBudgetValue">${state.settings.budgetAlertPct}%</b> de una categoría</label>
      <input type="range" min="50" max="100" step="5" id="advBudgetRange" value="${state.settings.budgetAlertPct}"></div>`;
  const range = document.getElementById('advBudgetRange');
  range.addEventListener('input', ()=>{ document.getElementById('advBudgetValue').textContent = range.value+'%'; });
  range.addEventListener('change', ()=>{ state.settings.budgetAlertPct = Number(range.value); persist(false); });
}

/* ---- Recordatorios ---- */
function renderRemindersArea(){
  const el = document.getElementById('advRemindersArea');
  if(!el) return;
  el.innerHTML = `
    <div class="toggle-row"><span>📊 Resumen diario</span><div class="switch ${state.settings.dailySummary?'on':''}" id="advDailySummaryToggle"></div></div>
    <div class="ob-field" style="margin-bottom:0;"><label>Hora del resumen</label>
      <input type="time" id="advDailySummaryTime" value="${state.settings.dailySummaryTime||'21:00'}" ${state.settings.dailySummary?'':'disabled'}></div>
    <p style="font-size:12px; color:var(--text-dim); margin-top:10px;">Los recordatorios de rutina, comidas y entrenamiento se editan en Ajustes → Rutina diaria / Personalizadas.</p>`;
  document.getElementById('advDailySummaryToggle').onclick = () => {
    state.settings.dailySummary = !state.settings.dailySummary;
    persist(true);
    renderRemindersArea();
  };
  document.getElementById('advDailySummaryTime').addEventListener('change', (e)=>{
    state.settings.dailySummaryTime = e.target.value;
    persist(true);
  });
}

/* ---- PWA: versión, actualizaciones, caché ---- */
async function renderPwaArea(){
  const el = document.getElementById('advPwaArea');
  if(!el) return;
  el.innerHTML = `
    <p style="font-size:13px; color:var(--text-dim); margin-bottom:10px;">La app se actualiza sola en segundo plano. Si hay una versión nueva lista, aparece un aviso arriba para aplicarla cuando quieras.</p>
    <div id="advPwaVersion" style="font-size:12px; color:var(--text-dim); margin-bottom:12px;">Buscando versión…</div>
    <div class="modal-actions">
      <button class="btn btn-ghost btn-small" id="advCheckUpdateBtn">🔄 Buscar actualizaciones</button>
      <button class="btn btn-ghost btn-small" id="advClearCacheBtn">🧹 Limpiar caché</button>
    </div>`;

  pwaService.getVersion().then(version => {
    const versionEl = document.getElementById('advPwaVersion');
    if(versionEl) versionEl.textContent = version ? `Versión instalada: ${version}` : 'No se pudo leer la versión todavía.';
  });

  document.getElementById('advCheckUpdateBtn').onclick = async () => {
    const btn = document.getElementById('advCheckUpdateBtn');
    btn.textContent = 'Buscando…';
    await pwaService.checkForUpdate();
    setTimeout(()=>{
      if(!btn) return;
      btn.textContent = pwaService.isUpdateAvailable() ? '✅ Versión nueva encontrada' : '✔️ Ya tienes la última versión';
      setTimeout(()=>{ if(btn) btn.textContent = '🔄 Buscar actualizaciones'; }, 2000);
    }, 1500);
  };
  document.getElementById('advClearCacheBtn').onclick = async () => {
    if(!confirm('Esto borrará los archivos guardados en caché por la app (no tus datos ni tu progreso). ¿Continuar?')) return;
    const btn = document.getElementById('advClearCacheBtn');
    btn.textContent = 'Limpiando…';
    const res = await pwaService.clearCache();
    if(btn) btn.textContent = res.ok ? '✅ Caché limpia' : '🧹 Limpiar caché';
    setTimeout(()=>{ if(btn) btn.textContent = '🧹 Limpiar caché'; }, 1500);
  };
}
