/* ================== js/utils/charts.js ==================
   Helpers de gráficos SVG reutilizados por varios widgets/pantallas. */

export function resolveColor(varStr){
  const m = varStr.match(/--([a-z-]+)/);
  if(!m) return varStr;
  return getComputedStyle(document.documentElement).getPropertyValue('--'+m[1]).trim();
}

export function legendNote(text){
  return `<p style="font-size:11px; color:var(--text-dim); margin-top:8px;">${text}</p>`;
}

export function renderBarChart(data){
  const w=300, h=150, pad=10;
  const max = Math.max(...data.map(d=>d.value), 1);
  const gap = (w-pad*2)/data.length;
  const barW = gap*0.55;
  let bars='';
  data.forEach((d,i)=>{
    const barH = (d.value/max)*(h-34);
    const x = pad + i*gap + (gap-barW)/2;
    const y = h-26-barH;
    const color = resolveColor(d.color || 'var(--accent)');
    bars += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(barH,2)}" rx="4" fill="${color}"></rect>`;
    bars += `<text x="${x+barW/2}" y="${h-10}" text-anchor="middle" class="chart-label">${d.label}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${bars}</svg>`;
}

/** V2.3.3 · Gráfico de línea suave con área degradada, para tendencias
 *  en el tiempo (cumplimiento semanal/mensual, gasto diario). `data`
 *  es [{label, value}]; opts.color acepta una var CSS (ej '--green'). */
export function renderLineChart(data, opts = {}){
  if(!data.length || !data.some(d=>d.value>0)) return '<p class="empty">Sin datos suficientes todavía.</p>';
  const w=300, h=150, padX=8, padTop=12, padBottom=24;
  const color = resolveColor(opts.color || 'var(--accent)');
  const values = data.map(d=>d.value);
  const max = Math.max(...values, opts.maxFloor || 1);
  const min = opts.startAtZero === false ? Math.min(0, ...values) : 0;
  const range = (max-min) || 1;
  const innerH = h-padTop-padBottom;
  const stepX = data.length>1 ? (w-padX*2)/(data.length-1) : 0;

  const pts = data.map((d,i)=>({
    x: padX + i*stepX,
    y: padTop + (1 - (d.value-min)/range) * innerH,
  }));

  let path = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for(let i=0;i<pts.length-1;i++){
    const p0 = pts[i-1] || pts[i], p1 = pts[i], p2 = pts[i+1], p3 = pts[i+2] || p2;
    const c1x = p1.x + (p2.x-p0.x)/6, c1y = p1.y + (p2.y-p0.y)/6;
    const c2x = p2.x - (p3.x-p1.x)/6, c2y = p2.y - (p3.y-p1.y)/6;
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  const baseline = h-padBottom;
  const last = pts[pts.length-1];
  const areaPath = `${path} L ${last.x.toFixed(1)} ${baseline} L ${pts[0].x.toFixed(1)} ${baseline} Z`;

  const gradId = 'lg' + Math.random().toString(36).slice(2,9);
  const dots = pts.map((p,i)=> i===pts.length-1
    ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="${color}" stroke="var(--bg-card)" stroke-width="2"></circle>`
    : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2" fill="${color}" opacity="0.5"></circle>`
  ).join('');

  const every = Math.max(1, Math.ceil(data.length/6));
  const labels = data.map((d,i)=> (i%every===0 || i===data.length-1)
    ? `<text x="${pts[i].x.toFixed(1)}" y="${h-8}" text-anchor="middle" class="chart-label">${d.label}</text>` : '').join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">
    <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.35"></stop>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"></stop>
    </linearGradient></defs>
    <path d="${areaPath}" fill="url(#${gradId})"></path>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"></path>
    ${dots}${labels}
  </svg>`;
}

export function polarPoint(cx,cy,r,angle){
  const rad=(angle-90)*Math.PI/180;
  return {x:cx+r*Math.cos(rad), y:cy+r*Math.sin(rad)};
}

export function arcPath(cx,cy,r,start,end){
  const s=polarPoint(cx,cy,r,end), e=polarPoint(cx,cy,r,start);
  const large=end-start<=180?0:1;
  return `M ${cx} ${cy} L ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 0 ${e.x.toFixed(2)} ${e.y.toFixed(2)} Z`;
}

export function renderPieChart(data){
  const total = data.reduce((s,d)=>s+d.value,0);
  if(!total) return '<p class="empty">Sin datos suficientes todavía.</p>';
  const size=180, cx=size/2, cy=size/2, r=size/2-6;
  let cum=0, paths='';
  data.forEach(d=>{
    if(d.value<=0) return;
    const start=cum/total*360; cum+=d.value; const end=cum/total*360;
    paths+=`<path d="${arcPath(cx,cy,r,start,end)}" fill="${d.color}"></path>`;
  });
  return `<svg viewBox="0 0 ${size} ${size}" width="180" height="180">${paths}</svg>`;
}

export function renderLegend(data){
  return `<div class="legend">${data.map(d=>`<div class="legend-item"><span class="legend-dot" style="background:${d.color}"></span>${d.label} · ${d.valueLabel ?? d.value}</div>`).join('')}</div>`;
}

/** Mini barra de progreso horizontal estilo "████████░░ 84%" usada en
 *  el panel de Estadísticas. Devuelve HTML, no SVG, para que sea liviana. */
export function renderProgressRow({ icon, label, pct, color }){
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  return `
    <div class="prow">
      <div class="prow-top">
        <span class="prow-label">${icon ? icon + ' ' : ''}${label}</span>
        <span class="prow-pct">${safePct}%</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${safePct}%; ${color ? `background:${color};` : ''}"></div></div>
    </div>`;
}
