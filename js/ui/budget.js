/* ================== js/ui/budget.js ================== */
import { state, saveState } from '../state.js';
import { uid, fmtCLP, todayISO } from '../config.js';
import { showModal, closeModal } from './modal.js';
import * as notificationService from '../services/notificationService.js';
import * as achievementsService from '../services/achievementsService.js';
import { playSound, vibrate } from '../utils/feedback.js';

export function isThisMonth(iso){
  const d = new Date(iso), n = new Date();
  return d.getFullYear()===n.getFullYear() && d.getMonth()===n.getMonth();
}
export function spentInCategory(catKey){
  return state.expenses.filter(e=>e.category===catKey && isThisMonth(e.date)).reduce((s,e)=>s+e.amount,0);
}
export function totalAllocated(){
  return Object.values(state.budget.categories).reduce((s,c)=>s+(c.allocated||0),0);
}
export function totalSpentThisMonth(){
  return state.expenses.filter(e=>isThisMonth(e.date)).reduce((s,e)=>s+e.amount,0);
}
export function daysLeftInMonth(){
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  return Math.max(1, last - now.getDate() + 1);
}

export function renderPresupuesto(){
  document.getElementById('budgetTotalLine').innerHTML = `${fmtCLP(state.budget.total)} al mes · ${fmtCLP(state.budget.total-totalSpentThisMonth())} restante`;
  const cats = state.budget.categories;
  document.getElementById('budgetCats').innerHTML = Object.entries(cats).map(([key,c])=>{
    const spent = spentInCategory(key);
    const pct = c.allocated ? Math.min(100, Math.round(spent/c.allocated*100)) : 0;
    return `
    <div class="budget-cat">
      <div class="row1">
        <span class="name">${c.icon} ${c.label}</span>
        <input type="number" value="${c.allocated}" data-edit-cat="${key}" style="width:110px; text-align:right; padding:6px 10px;">
      </div>
      <div class="progress-bar"><div class="progress-fill ${pct>=100?'red':''}" style="width:${pct}%"></div></div>
      <div class="row2"><span>Gastado: ${fmtCLP(spent)}</span><span>Restante: ${fmtCLP(c.allocated-spent)}</span></div>
    </div>`;
  }).join('');
  document.querySelectorAll('[data-edit-cat]').forEach(inp=>{
    inp.addEventListener('change', ()=>{
      const key = inp.dataset.editCat;
      state.budget.categories[key].allocated = +inp.value || 0;
      state.budget.total = totalAllocated();
      saveState(); renderPresupuesto();
    });
  });
  const recent = [...state.expenses].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  document.getElementById('expenseList').innerHTML = recent.length ? recent.map(e=>`
    <div class="expense-row">
      <div class="left"><span>${e.note || cats[e.category]?.label}</span><span class="cat">${cats[e.category]?.label} · ${e.date}</span></div>
      <div style="display:flex; align-items:center; gap:10px;"><span class="amt neg">-${fmtCLP(e.amount)}</span><button class="del-btn" data-delex="${e.id}">✕</button></div>
    </div>`).join('') : '<p class="empty">Sin movimientos registrados aún.</p>';
  document.querySelectorAll('[data-delex]').forEach(b=>{
    b.onclick = ()=>{ state.expenses = state.expenses.filter(e=>e.id!==b.dataset.delex); saveState(); renderPresupuesto(); };
  });
}

export function openExpenseModal(){
  const cats = state.budget.categories;
  const opts = Object.entries(cats).map(([k,c])=>`<option value="${k}">${c.icon} ${c.label}</option>`).join('');
  showModal(`
    <h3>Registrar gasto</h3>
    <div class="ob-field"><label>Categoría</label><select id="eCat">${opts}</select></div>
    <div class="ob-field"><label>Monto (CLP)</label><input id="eAmount" type="number" placeholder="0"></div>
    <div class="ob-field"><label>Nota (opcional)</label><input id="eNote" placeholder="Ej: Supermercado"></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="expCancelBtn">Cancelar</button>
      <button class="btn btn-primary" id="expSaveBtn">Guardar</button>
    </div>
  `);
  document.getElementById('expCancelBtn').onclick = closeModal;
  document.getElementById('expSaveBtn').onclick = saveExpense;
}

function saveExpense(){
  const amount = +document.getElementById('eAmount').value || 0;
  if(amount<=0) return;
  const catKey = document.getElementById('eCat').value;
  state.expenses.push({ id:uid(), category:catKey, amount, note:document.getElementById('eNote').value.trim(), date: todayISO() });
  saveState();
  checkBudgetAlert(catKey);
  closeModal(); renderPresupuesto();
}

/** Ajustes avanzados → Presupuesto: "avisarme cuando gaste más del X%
 *  de una categoría". Se revisa justo después de guardar un gasto y,
 *  si se acaba de cruzar el umbral en esta categoría, se dispara un
 *  aviso una sola vez (no en cada gasto siguiente del mismo mes). */
function checkBudgetAlert(catKey){
  const cat = state.budget.categories[catKey];
  if(!cat || !cat.allocated) return;
  const threshold = state.settings?.budgetAlertPct ?? 90;
  const pct = Math.round(spentInCategory(catKey) / cat.allocated * 100);
  const monthTag = new Date().toISOString().slice(0,7);
  const alertKey = `budgetAlert-${catKey}-${monthTag}`;
  state._budgetAlertsSent = state._budgetAlertsSent || {};
  if(pct >= threshold && !state._budgetAlertsSent[alertKey]){
    state._budgetAlertsSent[alertKey] = true;
    saveState();
    const s = state.settings || {};
    playSound('notify', s.sound !== false);
    vibrate(20, s.vibration !== false);
    notificationService.showInstantNotification(
      '💰 Presupuesto al límite',
      `Ya usaste ${pct}% de tu presupuesto en ${cat.label} este mes.`,
      { sound:false, vibrate:false, respectQuietHours:true }
    );
  }
  // Cualquier gasto también puede afectar el logro "Sin gastar de más"
  // (si ya te pasaste, deja de contar el mes actual en la racha).
  const fresh = achievementsService.checkNewly(state);
  if(fresh.length) saveState();
}
