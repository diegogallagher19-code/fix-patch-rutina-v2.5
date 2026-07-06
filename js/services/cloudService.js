/* ================== js/services/cloudService.js ==================
   Sincronización opcional con Supabase. Si CONFIG.SUPABASE_URL /
   SUPABASE_ANON_KEY están vacíos, todo este módulo queda inactivo y
   la app sigue funcionando 100% local. */
import { CONFIG, isCloudConfigured } from '../config.js';

let supaClient = null;
let currentUser = null;
let pushTimer = null;
const listeners = new Set();

function notify(){ listeners.forEach(cb => { try{ cb(currentUser); }catch(e){} }); }
export function onAuthChange(cb){ listeners.add(cb); return () => listeners.delete(cb); }
export function getUser(){ return currentUser; }

export function initSupabase(onReady){
  if(!isCloudConfigured()) return;
  if(!window.supabase){ setTimeout(()=>initSupabase(onReady), 400); return; }
  supaClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  supaClient.auth.getSession().then(({data})=>{
    if(data.session){ currentUser = data.session.user; }
    notify();
    if(onReady) onReady();
  });
  supaClient.auth.onAuthStateChange((_event, session)=>{
    currentUser = session ? session.user : null;
    notify();
    if(onReady) onReady();
  });
}

export async function login(email){
  if(!supaClient) return { error: 'Supabase no está configurado.' };
  const { error } = await supaClient.auth.signInWithOtp({ email });
  return { error: error ? error.message : null };
}

export async function logout(){
  if(!supaClient) return;
  await supaClient.auth.signOut();
  currentUser = null;
  notify();
}

export function scheduleCloudPush(state){
  if(!isCloudConfigured() || !currentUser) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => cloudPush(state), 1200);
}

export async function cloudPush(state){
  if(!isCloudConfigured() || !supaClient || !currentUser) return;
  await supaClient.from('user_state').upsert({ user_id: currentUser.id, data: state, updated_at: new Date().toISOString() });
}

export async function cloudPull(){
  if(!isCloudConfigured() || !supaClient || !currentUser) return null;
  const { data } = await supaClient.from('user_state').select('data, updated_at').eq('user_id', currentUser.id).maybeSingle();
  if(data && data.data){
    return { data: data.data, updatedAt: new Date(data.updated_at).getTime() };
  }
  return null;
}

function urlBase64ToUint8Array(base64String){
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i=0;i<rawData.length;++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export async function setupPush(){
  if(!CONFIG.VAPID_PUBLIC_KEY) return false;
  if(!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  try{
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey: urlBase64ToUint8Array(CONFIG.VAPID_PUBLIC_KEY) });
    if(isCloudConfigured() && supaClient && currentUser){
      await supaClient.from('push_subscriptions').upsert({ user_id: currentUser.id, subscription: sub.toJSON() });
    }
    return true;
  }catch(e){ return false; }
}

export function registerServiceWorker(){
  // Mantenido por compatibilidad, pero el registro real (con detección
  // de actualizaciones, versión, etc.) ahora vive en pwaService.js —
  // ver js/services/pwaService.js → registerServiceWorker().
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
}
