/* ================== js/ui/modal.js ================== */
export function showModal(html){
  document.getElementById('modalRoot').innerHTML = `<div class="modal-bg" id="modalBg"><div class="modal">${html}</div></div>`;
  document.getElementById('modalBg').onclick = (event)=>{ if(event.target.id==='modalBg') closeModal(); };
}
export function closeModal(){
  document.getElementById('modalRoot').innerHTML = '';
}
