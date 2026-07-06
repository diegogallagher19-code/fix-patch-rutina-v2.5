/* ================== js/app.js ==================
   Punto de entrada. Arma el router de pantallas y arranca todos los
   servicios (clima, notificaciones, nube, service worker). */
import { state, saveState, replaceState, initState } from './state.js';
import * as onboarding from './ui/onboarding.js';
import { renderInicio } from './ui/dashboard.js';
import { renderAgenda, openAgendaModal } from './ui/calendar.js';
import { renderPresupuesto, openExpenseModal } from './ui/budget.js';
import { renderEstadisticas } from './ui/stats.js';
import * as settings from './ui/settings.js';
import * as advancedSettings from './ui/advancedSettings.js';
import * as advancedStats from './ui/advancedStats.js';
import { WEATHER_ICON, fetchWeather } from './services/weatherService.js';
import * as notificationService from './services/notificationService.js';
import * as alarmService from './services/alarmService.js';
import * as cloudService from './services/cloudService.js';
import * as pwaService from './services/pwaService.js';
import { applyTheme, watchSystemTheme } from './utils/theme.js';

/* Le avisa al watchdog de index.html que este script (y todo su grafo
   de imports de arriba) cargó y arrancó correctamente. Si este archivo
   o cualquiera de sus imports 404ea o tiene un error, esta línea nunca
   se ejecuta — ver el watchdog en index.html para el aviso al usuario
   en ese caso. */
window.__miRutinaBoot = true;

let currentScreen = 'inicio';

function goScreen(name){
  currentScreen = name;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('screen-'+name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.screen===name));
  document.getElementById('fabBtn').classList.toggle('hidden', !(name==='agenda'||name==='presupuesto'));
  renderScreen(name);
}

function renderScreen(name){
  if(name==='inicio') renderInicio();
  if(name==='agenda') renderAgenda();
  if(name==='presupuesto') renderPresupuesto();
  if(name==='graficos') renderEstadisticas();
  if(name==='ajustes') settings.renderAjustes();
  if(name==='avanzado') advancedSettings.renderAvanzado();
  if(name==='statsavanzadas') advancedStats.renderStatsAvanzadas();
}

function renderWeatherChip(){
  const chip = document.getElementById('weatherChip');
  if(!chip) return;
  if(!state.weather){ chip.classList.add('hidden'); return; }
  chip.classList.remove('hidden');
  chip.textContent = `${WEATHER_ICON[state.weather.condition]||'🌤️'} ${state.weather.temp}°C`;
}

/* ---- PWA: indicador de "nueva versión disponible" ---- */
function setupUpdateBanner(){
  const banner = document.getElementById('updateBanner');
  const btn = document.getElementById('updateBannerBtn');
  if(!banner || !btn) return;
  pwaService.onUpdateAvailable((available) => {
    banner.classList.toggle('hidden', !available);
  });
  btn.onclick = () => {
    btn.textContent = 'Actualizando…';
    pwaService.applyUpdate();
  };
}

function initApp(){
  applyTheme(state.settings?.theme || 'dark');
  watchSystemTheme(() => state.settings?.theme || 'dark');

  const hour = new Date().getHours();
  document.getElementById('greetSmall').textContent = hour<12 ? '☀️ Buenos días' : (hour<19 ? '🌤️ Buenas tardes' : '🌙 Buenas noches');
  document.getElementById('greetName').textContent = state.profile.name;
  document.getElementById('avatarInit').textContent = ((state.profile.name||'')[0]||'?').toUpperCase();

  document.getElementById('fabBtn').onclick = ()=>{
    if(currentScreen==='agenda') openAgendaModal();
    if(currentScreen==='presupuesto') openExpenseModal();
  };

  renderWeatherChip();
  fetchWeather((weather)=>{
    state.weather = weather;
    saveState();
    renderWeatherChip();
    if(currentScreen==='inicio') renderInicio();
  });

  if(state.profile.notifEnabled){
    alarmService.syncFromState(state);
    notificationService.resumeIfGranted();
  }

  setupUpdateBanner();
  pwaService.registerServiceWorker();
  goScreen('inicio');
}

function enterApp(){
  document.getElementById('onboarding').style.display='none';
  document.getElementById('app').style.display='flex';
  initApp();
}

/* Algunos botones de la interfaz siguen usando onclick="..." en el HTML
   (igual que en el archivo original), así que exponemos aquí las pocas
   funciones que necesitan ser globales. Toda la lógica real vive en los
   módulos de js/ui y js/services — esto es solo el "cableado". */
window.goScreen = goScreen;
window.enableNotifications = () => settings.enableNotifications();
window.saveProfileSettings = () => settings.saveProfileSettings();
window.resetAll = () => settings.resetAll(initApp);

/* Saca el splash de encima pase lo que pase (fade + display:none) y
   sigue al flujo normal (onboarding o app). Aislado en su propia función
   para poder llamarlo tanto desde el arranque normal como desde el
   fallback de error de abajo. */
function dismissSplashAndContinue(){
  const splash = document.getElementById('splash');
  if(splash){
    splash.classList.add('fade-out');
    setTimeout(()=>{ splash.style.display='none'; }, 480);
  }
  if(state.profile.onboarded){
    enterApp();
  } else {
    document.getElementById('app').style.display='none';
    onboarding.renderOnboarding(enterApp);
  }
}

/* Si algo de lo de arriba falla (bug, IndexedDB rara, dato viejo
   incompatible), esto evita que la app quede trabada en el splash para
   siempre: muestra un aviso con un botón para recargar. */
function showBootError(err){
  console.error('Mi Rutina: error al iniciar', err);
  const splash = document.getElementById('splash');
  if(!splash) return;
  splash.innerHTML = `
    <div class="splash-logo">⚠️</div>
    <div class="splash-title">No se pudo cargar</div>
    <div style="font-size:13px; color:var(--text-dim); text-align:center; max-width:260px; line-height:1.4;">
      Quedó pegada al iniciar. Probá recargar; si sigue igual, borrá los
      datos del sitio desde los ajustes del navegador.
    </div>
    <button class="btn" style="margin-top:4px;" onclick="location.reload()">Recargar</button>
  `;
  splash.classList.remove('fade-out');
}

(async function boot(){
  // Hidrata storageService (IndexedDB + migración desde localStorage) y
  // recién ahí carga el estado real del usuario. Se corre contra un
  // timeout límite: si IndexedDB se cuelga (pasa en algunos navegadores/
  // modo privado), no queremos que la app quede pegada en el splash para
  // siempre — mejor arrancar con lo que haya, aunque sea el estado
  // default, a quedarse esperando indefinidamente.
  const BOOT_TIMEOUT_MS = 6000;
  let bootTimedOut = false;
  const timeout = new Promise(resolve=>{
    setTimeout(()=>{ bootTimedOut = true; resolve('timeout'); }, BOOT_TIMEOUT_MS);
  });

  try{
    await Promise.race([initState(), timeout]);
    if(bootTimedOut){
      console.warn('Mi Rutina: storage.ready() tardó más de '+BOOT_TIMEOUT_MS+'ms; sigo con el estado que haya en memoria.');
    }
    applyTheme(state.settings?.theme || 'dark');
    notificationService.reload();

    cloudService.initSupabase(async ()=>{
      const user = cloudService.getUser();
      if(user){
        const remote = await cloudService.cloudPull();
        if(remote && remote.updatedAt > (state._updatedAt||0)){
          replaceState(remote.data);
          if(state.profile.onboarded) enterApp();
        }
      }
      if(currentScreen==='ajustes') settings.renderAjustes();
    });

    setTimeout(()=>{
      try{
        dismissSplashAndContinue();
      }catch(err){
        showBootError(err);
      }
    }, bootTimedOut ? 0 : 900);
  }catch(err){
    showBootError(err);
  }
})();
