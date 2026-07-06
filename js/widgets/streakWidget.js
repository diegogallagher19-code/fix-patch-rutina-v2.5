/* ================== js/widgets/streakWidget.js ==================
   Sistema de rachas: una sola tarjeta con racha actual (+ el aviso
   de "+1 hoy" cuando ya se cumplió el día), mejor racha histórica y
   días totales cumplidos al 100%.

     🔥 Racha actual            12 días  [+1 hoy]
     🏆 Mejor racha             21 días
     ✅ Días totales cumplidos  87

   Toda la matemática vive en progressService.getStreakInfo(state);
   acá solo se arma el HTML. */

export function renderStatTile(emoji, label, value){
  return `
    <div class="stat-tile">
      <div class="stat-tile-emoji">${emoji}</div>
      <div class="stat-tile-body">
        <div class="stat-tile-value">${value}</div>
        <div class="stat-tile-label">${label}</div>
      </div>
    </div>`;
}

/** "Racha actual" muestra la racha ASEGURADA (info.confirmed, sin
 *  contar hoy todavía) para que nunca "salte" ni se vaya a 0 mientras
 *  el día sigue en curso. El aporte de hoy se ve aparte, en un badge:
 *    - ya cumpliste el 100% de hoy      → badge sólido  "+1 hoy"
 *    - todavía te queda algo por hacer  → badge tenue   "+1 hoy"
 *    - no tienes nada agendado hoy      → sin badge */
function renderTodayBadge(info){
  if(info.todayDone) return `<span class="streak-today-badge done">+1 hoy</span>`;
  if(info.todayHasItems) return `<span class="streak-today-badge pending">+1 hoy</span>`;
  return '';
}

/** info = progressService.getStreakInfo(state):
 *  { confirmed, current, todayDone, todayHasItems, best, totalDaysCompleted } */
export function renderRachaCard(info){
  return `
    <div class="card">
      <div class="card-head"><h3>🔥 Sistema de rachas</h3></div>
      <div class="stat-tiles-grid">
        <div class="stat-tile">
          <div class="stat-tile-emoji">🔥</div>
          <div class="stat-tile-body">
            <div class="stat-tile-value">${info.confirmed} días ${renderTodayBadge(info)}</div>
            <div class="stat-tile-label">Racha actual</div>
          </div>
        </div>
        ${renderStatTile('🏆', 'Mejor racha', `${info.best} días`)}
        ${renderStatTile('✅', 'Días totales cumplidos', `${info.totalDaysCompleted}`)}
      </div>
    </div>`;
}
