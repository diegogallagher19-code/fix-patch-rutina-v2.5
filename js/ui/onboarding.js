/* ================== js/ui/onboarding.js ================== */
import { state, saveState, migrateSchedule } from '../state.js';
import { DAYS, TYPE_LABELS, uid, fmtCLP } from '../config.js';
import * as alarmService from '../services/alarmService.js';

let obStep = 1;
const OB_TOTAL_STEPS = 5;
let obDraft = { name:'', dietText:'', total:0, alimentacion:0, deudas:0, hormiga:0, extras:0, includeWork:false, schedule: [] };

export function resetDraft(){
  obStep = 1;
  obDraft = { name:'', dietText:'', total:0, alimentacion:0, deudas:0, hormiga:0, extras:0, includeWork:false, schedule: [] };
}

export function renderOnboarding(onFinish){
  const root = document.getElementById('onboarding');
  document.getElementById('app').style.display='none';
  root.style.display='flex';
  let dots=''; for(let i=1;i<=OB_TOTAL_STEPS;i++) dots+=`<div class="ob-dot ${i<=obStep?'active':''}"></div>`;
  let body='';
  if(obStep===1) body = obStep1();
  else if(obStep===2) body = obStep2();
  else if(obStep===3) body = obStep3();
  else if(obStep===4) body = obStep4();
  else body = obStep5();
  root.innerHTML = `<div class="ob-progress">${dots}</div>${body}`;
  wireOnboardingStep(onFinish);
}

function obStep1(){
  return `
  <div class="ob-step">
    <div class="ob-eyebrow">Paso 1 de ${OB_TOTAL_STEPS}</div>
    <div class="ob-title">¿Cómo te llamas?</div>
    <div class="ob-sub">Así personalizamos tu rutina, tus comidas y tu presupuesto.</div>
    <div class="ob-field"><label>Tu nombre</label><input id="inName" placeholder="Ej: Diego" value="${obDraft.name}"></div>
    <div class="ob-nav"><button class="btn btn-primary" id="obNext">Continuar</button></div>
  </div>`;
}
function obStep2(){
  return `
  <div class="ob-step">
    <div class="ob-eyebrow">Paso 2 de ${OB_TOTAL_STEPS}</div>
    <div class="ob-title">¿Qué estás comiendo / qué dieta sigues?</div>
    <div class="ob-sub">Cuéntalo con tus palabras. Lo combinamos con tu presupuesto y el clima para darte ideas, no para imponerte un menú.</div>
    <div class="ob-field">
      <label>Tu alimentación actual</label>
      <textarea id="inDietText" rows="5" placeholder="Ej: Estoy comiendo alto en proteína, evito harinas en la noche, almuerzo fuera entre semana...">${obDraft.dietText||''}</textarea>
    </div>
    <div class="ob-nav"><button class="btn btn-ghost" id="obBack">Atrás</button><button class="btn btn-primary" id="obNext">Continuar</button></div>
  </div>`;
}
function obStep3(){
  return `
  <div class="ob-step">
    <div class="ob-eyebrow">Paso 3 de ${OB_TOTAL_STEPS}</div>
    <div class="ob-title">Tu presupuesto del mes</div>
    <div class="ob-sub">Define cuánto tienes en total y cómo se reparte. Podrás editarlo siempre desde la app.</div>
    <div class="ob-field"><label>Presupuesto mensual total (CLP)</label><input id="inTotal" type="number" inputmode="numeric" value="${obDraft.total||''}" placeholder="Ej: 350000"></div>
    <div class="budget-row"><div class="label-wrap">🍽 <span>Alimentación</span></div><input id="inAliment" type="number" value="${obDraft.alimentacion||''}" placeholder="0"></div>
    <div class="budget-row"><div class="label-wrap">💳 <span>Deudas</span></div><input id="inDeudas" type="number" value="${obDraft.deudas||''}" placeholder="0"></div>
    <div class="budget-row"><div class="label-wrap">☕ <span>Gastos hormiga</span></div><input id="inHormiga" type="number" value="${obDraft.hormiga||''}" placeholder="0"></div>
    <div class="budget-row"><div class="label-wrap">✨ <span>Extras</span></div><input id="inExtras" type="number" value="${obDraft.extras||''}" placeholder="0"></div>
    <div class="budget-remaining" id="remainingLine">—</div>
    <div class="ob-nav"><button class="btn btn-ghost" id="obBack">Atrás</button><button class="btn btn-primary" id="obNext">Continuar</button></div>
  </div>`;
}
function obStep4(){
  const items = obDraft.schedule.map(s=>`
    <div class="sched-mini">
      <div class="meta"><div class="title">${s.title}</div>${s.day} · ${s.time} · ${TYPE_LABELS[s.type]}</div>
      <button class="del-btn" data-del="${s.id}">✕</button>
    </div>`).join('') || '<p class="empty">Aún no agregas actividades.</p>';
  const dayOpts = DAYS.map(d=>`<option value="${d}">${d}</option>`).join('');
  return `
  <div class="ob-step">
    <div class="ob-eyebrow">Paso 4 de ${OB_TOTAL_STEPS}</div>
    <div class="ob-title">Arma tu horario</div>
    <div class="ob-sub">Agrega comidas, entrenamientos y actividades. Es opcional incluir tus horarios laborales.</div>
    <div class="toggle-row"><span>Incluir actividades laborales</span><div class="switch ${obDraft.includeWork?'on':''}" id="workToggle"></div></div>
    <div id="schedList" class="scroll-list">${items}</div>
    <div class="ob-field" style="margin-top:10px;">
      <label>Nueva actividad</label>
      <div class="add-inline"><input id="inActTitle" placeholder="Título (ej: Almuerzo, Muay Thai)"></div>
      <div class="add-inline" style="margin-top:8px;">
        <select id="inActDay">${dayOpts}</select>
        <input id="inActTime" type="time" value="08:00">
      </div>
      <div class="add-inline" style="margin-top:8px;">
        <select id="inActType">
          <option value="actividad">Actividad</option>
          <option value="comida">Comida</option>
          <option value="entrenamiento">Entrenamiento</option>
          <option value="trabajo">Trabajo</option>
        </select>
        <button class="btn btn-primary btn-small" id="addActBtn" style="flex:0 0 auto;">Agregar</button>
      </div>
    </div>
    <div class="ob-nav"><button class="btn btn-ghost" id="obBack">Atrás</button><button class="btn btn-primary" id="obNext">Continuar</button></div>
  </div>`;
}
function obStep5(){
  const remaining = obDraft.total - (obDraft.alimentacion+obDraft.deudas+obDraft.hormiga+obDraft.extras);
  return `
  <div class="ob-step">
    <div class="ob-eyebrow">Paso 5 de ${OB_TOTAL_STEPS}</div>
    <div class="ob-title">Todo listo, ${obDraft.name||''}</div>
    <div class="ob-sub">Revisa tu configuración antes de entrar.</div>
    <div class="card" style="margin-bottom:10px;">
      <p style="font-size:13px; color:var(--text-dim);">Tu alimentación</p>
      <p style="font-weight:700; margin-bottom:10px; white-space:pre-wrap;">${obDraft.dietText || 'No describiste tu alimentación aún.'}</p>
      <p style="font-size:13px; color:var(--text-dim);">Presupuesto mensual</p>
      <p style="font-weight:700; margin-bottom:10px;">${fmtCLP(obDraft.total)}</p>
      <p style="font-size:13px; color:var(--text-dim);">Actividades cargadas</p>
      <p style="font-weight:700;">${obDraft.schedule.length}</p>
      ${remaining!==0 ? `<p style="color:${remaining<0?'var(--red)':'var(--yellow)'}; font-size:12px; margin-top:10px;">${remaining<0?'Tu reparto supera el total por '+fmtCLP(Math.abs(remaining)):'Te quedan '+fmtCLP(remaining)+' sin asignar — puedes dejarlo en Extras.'}</p>` : ''}
    </div>
    <div class="ob-nav"><button class="btn btn-ghost" id="obBack">Atrás</button><button class="btn btn-primary" id="obEnter">Entrar</button></div>
  </div>`;
}
function wireOnboardingStep(onFinish){
  const next = document.getElementById('obNext');
  const back = document.getElementById('obBack');
  const enter = document.getElementById('obEnter');
  if(back) back.onclick = ()=>{ obStep--; renderOnboarding(onFinish); };
  if(next) next.onclick = ()=>{ collectStep(); obStep++; renderOnboarding(onFinish); };
  if(enter) enter.onclick = ()=>finishOnboarding(onFinish);
  if(obStep===3){
    const ids = ['inTotal','inAliment','inDeudas','inHormiga','inExtras'];
    const updateRemaining = ()=>{
      const total = +document.getElementById('inTotal').value || 0;
      const a = +document.getElementById('inAliment').value || 0;
      const d = +document.getElementById('inDeudas').value || 0;
      const h = +document.getElementById('inHormiga').value || 0;
      const e = +document.getElementById('inExtras').value || 0;
      const rem = total - (a+d+h+e);
      const line = document.getElementById('remainingLine');
      line.textContent = rem===0 ? 'Presupuesto asignado por completo ✓' : (rem>0? 'Sin asignar: '+fmtCLP(rem) : 'Excede el total por '+fmtCLP(Math.abs(rem)));
      line.className = 'budget-remaining ' + (rem<0?'bad':'ok');
    };
    ids.forEach(id=>document.getElementById(id).addEventListener('input', updateRemaining));
    updateRemaining();
  }
  if(obStep===4){
    document.getElementById('workToggle').onclick = ()=>{ obDraft.includeWork = !obDraft.includeWork; renderOnboarding(onFinish); };
    document.getElementById('addActBtn').onclick = ()=>{
      const title = document.getElementById('inActTitle').value.trim();
      if(!title) return;
      obDraft.schedule.push({ id:uid(), title, day:document.getElementById('inActDay').value, time:document.getElementById('inActTime').value, type:document.getElementById('inActType').value });
      renderOnboarding(onFinish);
    };
    document.querySelectorAll('[data-del]').forEach(b=>{
      b.onclick = ()=>{ obDraft.schedule = obDraft.schedule.filter(s=>s.id!==b.dataset.del); renderOnboarding(onFinish); };
    });
  }
}
function collectStep(){
  if(obStep===1){ obDraft.name = document.getElementById('inName').value.trim() || 'Tú'; }
  if(obStep===2){ obDraft.dietText = document.getElementById('inDietText').value.trim(); }
  if(obStep===3){
    obDraft.total = +document.getElementById('inTotal').value || 0;
    obDraft.alimentacion = +document.getElementById('inAliment').value || 0;
    obDraft.deudas = +document.getElementById('inDeudas').value || 0;
    obDraft.hormiga = +document.getElementById('inHormiga').value || 0;
    obDraft.extras = +document.getElementById('inExtras').value || 0;
  }
}
function finishOnboarding(onFinish){
  state.profile.name = obDraft.name || 'Tú';
  state.profile.dietText = obDraft.dietText || '';
  state.profile.onboarded = true;
  state.budget.total = obDraft.total;
  state.budget.categories.alimentacion.allocated = obDraft.alimentacion;
  state.budget.categories.deudas.allocated = obDraft.deudas;
  state.budget.categories.hormiga.allocated = obDraft.hormiga;
  state.budget.categories.extras.allocated = obDraft.extras;
  state.schedule = migrateSchedule(obDraft.schedule, state.settings);
  saveState();
  alarmService.syncFromState(state);
  document.getElementById('onboarding').style.display='none';
  document.getElementById('app').style.display='flex';
  if(onFinish) onFinish();
}
