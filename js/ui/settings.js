/* ================== js/ui/settings.js ================== */
import { state, saveState, resetState, downloadBackup, restoreBackupFromFile } from '../state.js';
import { DAYS, uid, isCloudConfigured, CONFIG } from '../config.js';
import { showModal, closeModal } from './modal.js';
import * as notificationService from '../services/notificationService.js';
import * as alarmService from '../services/alarmService.js';
import * as cloudService from '../services/cloudService.js';
import * as onboarding from './onboarding.js';

export function renderAjustes(){
  document.getElementById('setName').value = state.profile.name;
  document.getElementById('setDiet').value = state.profile.dietText || '';
  renderNotifStatus();
  renderRoutinesArea();
  renderCustomNotifsArea();
  renderCloudArea();
  renderBackupArea();
}

export function saveProfileSettings(){
  state.profile.name = document.getElementById('setName').value.trim() || state.profile.name;
  state.profile.dietText = document.getElementById('setDiet').value.trim();
  saveState();
  document.getElementById('greetName').textContent = state.profile.name;
  document.getElementById('avatarInit').textContent = (state.profile.name[0]||'?').toUpperCase();
  alert('Perfil actualizado');
}

export function resetAll(onDone){
  if(!confirm('Esto borrará todos tus datos y volverás a la configuración inicial. ¿Continuar?')) return;
  notificationService.cancelAll();
  resetState();
  onboarding.resetDraft();
  document.getElementById('app').style.display='none';
  onboarding.renderOnboarding(onDone);
}

/* ---- NOTIFICACIONES: estado general + permiso ---- */
function renderNotifStatus(){
  const el = document.getElementById('notifStatus');
  const btn = document.getElementById('notifBtn');
  if(!notificationService.isSupported()){
    el.textContent='Tu navegador no soporta notificaciones.';
    btn.classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  if(notificationService.hasPermission() && state.profile.notifEnabled){
    el.innerHTML = '✅ Notificaciones activadas' + (isCloudConfigured() && CONFIG.VAPID_PUBLIC_KEY ? ' · push real configurado' : ' · solo dentro de la app (push real pendiente de configurar)');
    btn.textContent = 'Reactivar / probar';
  } else if(Notification.permission==='denied'){
    el.textContent = 'Bloqueadas en este navegador. Actívalas desde los ajustes de Safari/iOS para este sitio.';
  } else {
    el.textContent = 'Aún no activadas.';
    btn.textContent = 'Activar notificaciones';
  }
}

export async function enableNotifications(){
  const perm = await notificationService.requestPermission();
  state.profile.notifEnabled = perm==='granted';
  saveState();
  if(state.profile.notifEnabled){
    alarmService.syncFromState(state);
    notificationService.startScheduler();
    cloudService.setupPush().catch(()=>{});
    notificationService.showInstantNotification('Mi Rutina', '¡Notificaciones activadas! Te avisaremos a la hora de tu rutina, comidas y entrenamientos.');
  }
  renderNotifStatus();
}

/* ---- RUTINA (despertar / limpiar / estudiar / dormir) ---- */
function renderRoutinesArea(){
  const el = document.getElementById('routinesArea');
  if(!el) return;
  el.innerHTML = state.routines.map(r => `
    <div class="toggle-row" data-routine="${r.id}">
      <span>${r.icon} ${r.label}</span>
      <div style="display:flex; align-items:center; gap:10px;">
        <input type="time" value="${r.time}" data-routine-time="${r.id}" style="width:110px;">
        <div class="switch ${r.enabled?'on':''}" data-routine-toggle="${r.id}"></div>
      </div>
    </div>`).join('');

  el.querySelectorAll('[data-routine-toggle]').forEach(sw => {
    sw.onclick = () => {
      const id = sw.dataset.routineToggle;
      const r = state.routines.find(x=>x.id===id);
      r.enabled = !r.enabled;
      saveState();
      if(state.profile.notifEnabled) alarmService.syncFromState(state);
      renderRoutinesArea();
    };
  });
  el.querySelectorAll('[data-routine-time]').forEach(inp => {
    inp.addEventListener('change', () => {
      const id = inp.dataset.routineTime;
      const r = state.routines.find(x=>x.id===id);
      r.time = inp.value;
      saveState();
      if(state.profile.notifEnabled) alarmService.syncFromState(state);
    });
  });
}

/* ---- PERSONALIZADAS ---- */
function renderCustomNotifsArea(){
  const el = document.getElementById('customNotifsArea');
  if(!el) return;
  const list = state.customNotifications || [];
  el.innerHTML = (list.length ? list.map(c => `
    <div class="sched-mini">
      <div class="meta"><div class="title">${c.title}</div>${c.time}${c.days && c.days.length ? ' · ' + c.days.map(d=>d.slice(0,3)).join(', ') : ' · todos los días'}</div>
      <button class="del-btn" data-del-custom="${c.id}">✕</button>
    </div>`).join('') : '<p class="empty">Aún no creas recordatorios personalizados.</p>')
    + `<button class="btn btn-ghost btn-small" id="addCustomNotifBtn" style="width:100%; margin-top:10px;">+ Nuevo recordatorio</button>`;

  document.getElementById('addCustomNotifBtn').onclick = openCustomNotifModal;
  el.querySelectorAll('[data-del-custom]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.delCustom;
      state.customNotifications = state.customNotifications.filter(c=>c.id!==id);
      notificationService.cancelNotification('personalizada-' + id);
      saveState();
      renderCustomNotifsArea();
    };
  });
}

function openCustomNotifModal(){
  const dayOpts = DAYS.map(d=>`<option value="${d}">${d}</option>`).join('');
  showModal(`
    <h3>Nuevo recordatorio</h3>
    <div class="ob-field"><label>Título</label><input id="cnTitle" placeholder="Ej: Tomar agua"></div>
    <div class="ob-field"><label>Mensaje (opcional)</label><input id="cnBody" placeholder="Ej: Hidrátate antes de seguir"></div>
    <div class="ob-field"><label>Hora</label><input id="cnTime" type="time" value="09:00"></div>
    <div class="ob-field"><label>Días (deja vacío para todos los días)</label>
      <select id="cnDays" multiple size="4">${dayOpts}</select>
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="cnCancelBtn">Cancelar</button>
      <button class="btn btn-primary" id="cnSaveBtn">Crear</button>
    </div>
  `);
  document.getElementById('cnCancelBtn').onclick = closeModal;
  document.getElementById('cnSaveBtn').onclick = saveCustomNotif;
}

function saveCustomNotif(){
  const title = document.getElementById('cnTitle').value.trim();
  if(!title) return;
  const body = document.getElementById('cnBody').value.trim();
  const time = document.getElementById('cnTime').value || '09:00';
  const days = Array.from(document.getElementById('cnDays').selectedOptions).map(o=>o.value);
  const entry = { id: uid(), title, body, time, days, enabled: true };
  state.customNotifications = state.customNotifications || [];
  state.customNotifications.push(entry);
  saveState();
  if(state.profile.notifEnabled) alarmService.syncFromState(state);
  closeModal();
  renderCustomNotifsArea();
}

/* ---- SINCRONIZACIÓN EN LA NUBE ---- */
function renderCloudArea(){
  const el = document.getElementById('cloudArea');
  if(!isCloudConfigured()){
    el.innerHTML = `<p style="font-size:13px; color:var(--text-dim);">La sincronización entre tus dispositivos aún no está configurada. Pídele a quien mantiene esta app que complete las credenciales de Supabase en el código (CONFIG) — luego aparecerá aquí el inicio de sesión.</p>`;
    return;
  }
  const currentUser = cloudService.getUser();
  if(currentUser){
    el.innerHTML = `
      <p style="font-size:13px; margin-bottom:10px;">Conectado como <b>${currentUser.email}</b></p>
      <div class="modal-actions">
        <button class="btn btn-ghost btn-small" id="cloudSyncBtn">Sincronizar ahora</button>
        <button class="btn btn-ghost btn-small" id="cloudLogoutBtn">Cerrar sesión</button>
      </div>`;
    document.getElementById('cloudSyncBtn').onclick = async () => { await cloudService.cloudPush(state); };
    document.getElementById('cloudLogoutBtn').onclick = async () => { await cloudService.logout(); renderCloudArea(); };
  } else {
    el.innerHTML = `
      <p style="font-size:13px; color:var(--text-dim); margin-bottom:10px;">Inicia sesión con tu correo para llevar tus datos entre iPhone, iPad y PC.</p>
      <div class="ob-field"><input id="cloudEmail" type="email" placeholder="tu@correo.com"></div>
      <button class="btn btn-primary btn-small" id="cloudLoginBtn">Enviar enlace de acceso</button>`;
    document.getElementById('cloudLoginBtn').onclick = async () => {
      const email = document.getElementById('cloudEmail').value.trim();
      if(!email) return;
      const { error } = await cloudService.login(email);
      if(error) alert('Error: '+error);
      else alert('Te enviamos un enlace a '+email+'. Ábrelo desde este mismo dispositivo para iniciar sesión.');
    };
  }
}

/* ---- RESPALDO / RESTAURACIÓN ---- */
function renderBackupArea(){
  const statusEl = document.getElementById('backupStatus');
  const backupBtn = document.getElementById('backupNowBtn');
  const restoreBtn = document.getElementById('restoreBackupBtn');
  const fileInput = document.getElementById('restoreFileInput');
  if(!backupBtn || !restoreBtn || !fileInput) return;

  backupBtn.onclick = () => {
    try{
      downloadBackup();
      if(statusEl) statusEl.textContent = 'Respaldo descargado ✅ · ' + new Date().toLocaleString();
    }catch(e){
      alert('No se pudo generar el respaldo: ' + e.message);
    }
  };

  restoreBtn.onclick = () => fileInput.click();

  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // permite volver a elegir el mismo archivo después
    if(!file) return;
    if(!confirm('Esto reemplazará los datos actuales de este dispositivo por los del respaldo. ¿Continuar?')) return;
    try{
      await restoreBackupFromFile(file);
      if(statusEl) statusEl.textContent = 'Respaldo restaurado ✅ · ' + new Date().toLocaleString();
      alert('Datos restaurados correctamente.');
      renderAjustes();
      document.getElementById('greetName').textContent = state.profile.name;
      document.getElementById('avatarInit').textContent = (state.profile.name[0]||'?').toUpperCase();
    }catch(e){
      alert('No se pudo restaurar el respaldo: ' + e.message);
    }
  };
}

export { renderCloudArea };
