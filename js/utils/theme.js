/* ================== js/utils/theme.js ==================
   Aplica el tema (oscuro / claro / automático) cambiando
   document.documentElement[data-theme], que es lo que leen las
   variables CSS del :root en index.html. */

export function resolveTheme(theme){
  if(theme === 'auto'){
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  }
  return theme === 'light' ? 'light' : 'dark';
}

export function applyTheme(theme){
  const effective = resolveTheme(theme);
  document.documentElement.setAttribute('data-theme', effective);
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content', effective === 'light' ? '#f5f1e8' : '#0b0a09');
}

let watching = false;
/** Vuelve a aplicar el tema si el sistema cambia de claro/oscuro
 *  mientras el ajuste esté en "auto". `getTheme` debe devolver el
 *  valor actual guardado (state.settings.theme). */
export function watchSystemTheme(getTheme){
  if(watching || !window.matchMedia) return;
  watching = true;
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const handler = () => { if(getTheme() === 'auto') applyTheme('auto'); };
  if(mq.addEventListener) mq.addEventListener('change', handler);
  else if(mq.addListener) mq.addListener(handler); // Safari viejo
}
