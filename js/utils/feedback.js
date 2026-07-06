/* ================== js/utils/feedback.js ==================
   Sonido y vibración cortos y reutilizables. No dependen de `state`
   directamente (reciben `enabled` como parámetro) para mantener el
   mismo criterio de desacople que notificationService/alarmService. */

let audioCtx = null;

function getCtx(){
  if(audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return null;
  audioCtx = new AC();
  return audioCtx;
}

/** Beep sintetizado (sin archivos externos) — dos tonos cortos. */
export function playSound(kind = 'tick', enabled = true){
  if(!enabled) return;
  try{
    const ctx = getCtx();
    if(!ctx) return;
    if(ctx.state === 'suspended') ctx.resume().catch(()=>{});
    const notes = kind === 'achievement' ? [880, 1174.66] : kind === 'notify' ? [660] : [520];
    let t = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
      t += 0.12;
    });
  }catch(e){ /* algunos navegadores bloquean audio sin gesto del usuario; se ignora */ }
}

/** Vibración corta (si el dispositivo/navegador lo soporta). */
export function vibrate(pattern = 15, enabled = true){
  if(!enabled) return;
  try{
    if('vibrate' in navigator) navigator.vibrate(pattern);
  }catch(e){ /* no-op */ }
}
