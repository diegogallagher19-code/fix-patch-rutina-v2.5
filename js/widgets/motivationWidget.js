/* ================== js/widgets/motivationWidget.js ==================
   Pinta la lista de mensajes de Motivación inteligente (ver
   motivationService.getMotivationalMessages): un mensaje por línea,
   con su emoji. */

export function renderMotivationList(messages){
  return messages.map(m => `
    <div class="motivation-line">
      <span class="mv-emoji">${m.emoji}</span>
      <span>${m.text}</span>
    </div>`).join('');
}
