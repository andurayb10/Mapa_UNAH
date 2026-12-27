/* Transporte UNAH · núcleo de la app: datos, navegación y pantallas */
(function(){
'use strict';
const D = self.DATA;
const RC = {'01':'#e6194b','02':'#2e9e44','03':'#2f5bd8','04':'#f58231','05':'#911eb4','06':'#00a6a6','07':'#c9a000','08':'#e032c8','09':'#7a5c2e','10':'#0b6e4f','11':'#9a1750','12':'#1f9bd6','13':'#ff6f91','14':'#5b6770','15':'#b5541c'};
const TOTAL = D.meta.totalColonias;
const GALERIA = [
  {f:'UNAH movilidad y territorio.png', img:'movilidad_territorio.jpg', mb:21.3, t:'Movilidad universitaria y territorio'},
  {f:'Cobertura transporte UNAH.jpg',   img:'cobertura.jpg',            mb:1.6,  t:'Análisis espacial de cobertura'},
  {f:'Rutas.png',                       img:'rutas.jpg',                mb:6.1,  t:'Ubicación de las rutas · UNAH 2026'},
  {f:'Colonias_Ruta 15.png',            img:'colonias_ruta15.jpg',      mb:3.4,  t:'Colonias transitadas por la Ruta 15'}
];

/* ---------- utilidades ---------- */
const $ = (s,r=document)=>r.querySelector(s), $$ = (s,r=document)=>Array.from(r.querySelectorAll(s));
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const fmt = (n,d=0)=>Number(n).toLocaleString('es-HN',{minimumFractionDigits:d,maximumFractionDigits:d});
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {get(k,def){try{const v=localStorage.getItem('pum_'+k);return v==null?def:JSON.parse(v)}catch{return def}}, set(k,v){try{localStorage.setItem('pum_'+k,JSON.stringify(v))}catch{}}};
const bdg = r=>`<span class="bdg" style="--c:${RC[r]||'#003366'}">Ruta ${esc(r)}</span>`;

/* ---------- datos derivados ---------- */
const COLS = D.colonias.map(c=>({...c,k:norm(c.n)}));
const ROUTES = D.routes.map(o=>{
  const cols = COLS.filter(c=>c.r.includes(o.r)), stops = D.stops.filter(s=>s.r===o.r);
  return {...o, c:RC[o.r]||'#003366', cols, stops, nc:cols.length, pct:cols.length/TOTAL*100};
}).sort((a,b)=>a.r.localeCompare(b.r));
const RBY = Object.fromEntries(ROUTES.map(r=>[r.r,r]));
const TOTKM = ROUTES.reduce((a,r)=>a+r.km,0), MAXPCT = Math.max(...ROUTES.map(r=>r.pct));

/* ---------- avisos y diálogos ---------- */
function toast(msg,opt={}){
  const t=document.createElement('div'); t.className='toast'; t.setAttribute('role','status');
  t.innerHTML=`<span>${esc(msg)}</span>`+(opt.label?`<button type="button">${esc(opt.label)}</button>`:'');
  if(opt.label) t.querySelector('button').addEventListener('click',()=>{opt.action&&opt.action(); t.remove();});
  $('#toasts').appendChild(t); if(opt.ms!==0) setTimeout(()=>t.remove(),opt.ms||3800); return t;
}
const dlg=$('#dlg'), dlgImg=$('#dlgImg');
function openDlg(title,html,foot){ $('#dlgT').textContent=title; $('#dlgB').innerHTML=html; const f=$('#dlgF'); f.hidden=!foot; f.innerHTML=foot||''; dlg.showModal(); }
[dlg,dlgImg].forEach(d=>d.addEventListener('click',e=>{ if(e.target===d||e.target.closest('[data-close]')) d.close(); }));
function confetti(){
  if(reduce) return; const cols=['#eab308','#facc15','#0f2c59','#1d4ed8','#fff'];
  for(let i=0;i<46;i++){ const s=document.createElement('span'); s.className='confetti'; s.style.cssText=`left:${Math.random()*100}vw;background:${cols[i%5]};animation-duration:${1.6+Math.random()*1.6}s;animation-delay:${Math.random()*.4}s;transform:rotate(${Math.random()*360}deg)`; document.body.appendChild(s); setTimeout(()=>s.remove(),4200); }
}

/* ---------- geografía sin conexión ---------- */
const geoCache={};
function getGeo(name){ return geoCache[name]||(geoCache[name]=fetch('app-data/'+name+'.json').then(r=>{if(!r.ok)throw new Error(name);return r.json()}).catch(e=>{delete geoCache[name];throw e})); }
const KX=lat=>111320*Math.cos(lat*Math.PI/180), KY=110540;
const dist=(a,b)=>Math.hypot((a[0]-b[0])*KX((a[1]+b[1])/2),(a[1]-b[1])*KY);
function segDist(p,a,b){ const k=KX(p[1]); const px=p[0]*k,py=p[1]*KY,ax=a[0]*k,ay=a[1]*KY,bx=b[0]*k,by=b[1]*KY,dx=bx-ax,dy=by-ay; const t=dx||dy?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy))):0; return Math.hypot(px-(ax+t*dx),py-(ay+t*dy)); }
function inRing(p,ring){ let c=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++){ const [xi,yi]=ring[i],[xj,yj]=ring[j]; if((yi>p[1])!==(yj>p[1])&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi) c=!c; } return c; }
function inGeom(p,g){ const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates; return polys.some(pl=>inRing(p,pl[0])&&!pl.slice(1).some(h=>inRing(p,h))); }
function getPos(){ return new Promise((res,rej)=>{ if(!navigator.geolocation) return rej(new Error('nogeo')); navigator.geolocation.getCurrentPosition(p=>res(p.coords),e=>rej(e),{enableHighAccuracy:true,timeout:12000,maximumAge:30000}); }); }
async function analyze(lon,lat){
  const p=[lon,lat], serv=await getGeo('servidas');
  const hit=serv.features.find(f=>inGeom(p,f.geometry));
  const col=hit?COLS.find(c=>c.n===hit.properties.n):null;
  const stops=D.stops.map(s=>({s,d:dist(p,[s.x,s.y])})).sort((a,b)=>a.d-b.d);
  let best=null; for(const [r,lines] of Object.entries(D.shapes)) for(const l of lines) for(let i=0;i<l.length-1;i++){ const d=segDist(p,l[i],l[i+1]); if(!best||d<best.d) best={r,d}; }
  return {lon,lat,col,stop:stops[0],stops:stops.slice(0,3),near:best};
}

/* ---------- SVG de recorrido ---------- */
function routeSvg(r,w,h,opt={}){
  const lines=D.shapes[r]||[]; const pts=lines.flat(); if(!pts.length) return '';
  const k=Math.cos(pts[0][1]*Math.PI/180); const xs=pts.map(p=>p[0]*k), ys=pts.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys), pad=opt.pad??8;
  const sc=Math.min((w-2*pad)/((x1-x0)||1),(h-2*pad)/((y1-y0)||1)), ox=(w-(x1-x0)*sc)/2, oy=(h-(y1-y0)*sc)/2;
  const P=p=>[(p[0]*k-x0)*sc+ox,(y1-p[1])*sc+oy];
  const d=lines.map(l=>l.map((p,i)=>{const q=P(p);return (i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}).join('')).join('');
  let extra=''; if(opt.stops){ extra=(RBY[r]?.stops||[]).map((s,i)=>{const q=P([s.x,s.y]);return `<circle class="s" style="--i:${i}" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="5"/>`}).join(''); }
  return `<svg class="${opt.cls||'mini'}" viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><path class="l" pathLength="1" d="${d}"/>${extra}</svg>`;
}

/* ---------- navegación ---------- */
const ORDER=['inicio','mapa','rutas','guia','mas'], VIEWS=['inicio','mapa','rutas','ruta','guia','mas'];
const TITLES={inicio:'Inicio',mapa:'Mapa',rutas:'Rutas',ruta:'Ruta',guia:'Guía',mas:'Más'};
let curV=null, curIdx=0, inited={};
function parseHash(){ const h=location.hash.replace(/^#\/?/,''); const [v,a]=h.split('/'); return {v:VIEWS.includes(v)?v:'inicio',arg:a}; }
function go(h){ if(location.hash===h) route(); else location.hash=h; }
function route(){
  const {v,arg}=parseHash(); const tab=v==='ruta'?'rutas':v, idx=ORDER.indexOf(tab);
  if(v==='ruta'&&!RBY[arg]) return go('#/rutas');
  const el=$('#v-'+v); const prev=curV; const back=(v!=='ruta'&&idx<curIdx)||(prev==='ruta'&&v==='rutas');
  if(prev!==v||v==='ruta'){
    $$('.view').forEach(x=>x.classList.remove('on','rev')); void el.offsetWidth; el.classList.toggle('rev',back); el.classList.add('on');
    if(v!=='rutas'||prev!=='ruta') el.scrollTop=0;
  }
  curV=v; curIdx=idx;
  $$('.tab').forEach(t=>{ if(t.dataset.t===tab) t.setAttribute('aria-current','page'); else t.removeAttribute('aria-current'); });
  $('#tabbar').style.setProperty('--i',idx);
  document.title=(v==='ruta'?`Ruta ${arg} · ${RBY[arg].n}`:TITLES[v])+' · Transporte UNAH';
  if(v==='inicio'&&!inited.kpi){ inited.kpi=1; animateKpis(); }
  if(v==='ruta') renderDetail(arg);
  if(v==='mapa') (self.PUM.map?self.PUM.map.onShow(arg):0);
  if(v==='mas') refreshStatus();
  if(v==='rutas') renderRutas(true);
}
window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{ const g=e.target.closest('[data-go]'); if(g){ e.preventDefault(); go(g.dataset.go);} });

/* ---------- INICIO: buscador ---------- */
const fIn=$('#fIn'), fList=$('#fList'), fRes=$('#fRes'); let fItems=[], fAct=-1;
function searchCols(q){ const t=norm(q).split(' ').filter(Boolean); if(!t.length) return []; const hit=COLS.filter(c=>t.every(x=>c.k.includes(x))); const st=c=>t.every(x=>c.k.split(' ').some(w=>w.startsWith(x)))?0:1; return hit.sort((a,b)=>st(a)-st(b)||a.n.localeCompare(b.n,'es')).slice(0,8); }
function openList(items){ fItems=items; fAct=-1; fList.innerHTML=items.map((c,i)=>`<div role="option" id="fo${i}" data-i="${i}" aria-selected="false"><span>${esc(c.n)}</span><small>${c.r.length} ruta${c.r.length>1?'s':''}</small></div>`).join(''); fList.classList.toggle('open',items.length>0); fIn.setAttribute('aria-expanded',String(items.length>0)); }
function closeList(){ fList.classList.remove('open'); fIn.setAttribute('aria-expanded','false'); }
function chips(rs,extra=''){ return `<div class="rchips">${rs.map((r,i)=>`<button class="rchip" style="--c:${r.c};--i:${i}" data-go="#/ruta/${r.r}"><div><b>Ruta ${r.r}</b><span>${esc(r.n)} · ${fmt(r.km,1)} km${extra&&extra[r.r]?' · '+extra[r.r]:''}</span></div><em>Ver ruta →</em></button>`).join('')}</div>`; }
function showCol(c){
  const rs=c.r.map(r=>RBY[r]).filter(Boolean).sort((a,b)=>a.r.localeCompare(b.r)); const all=rs.length===ROUTES.length;
  store.set('col',c.n);
  fRes.innerHTML=`<h3>📍 ${esc(c.n)}</h3><p class="sub">${all?'A Ciudad Universitaria llegan las '+rs.length+' rutas.':`Te ${rs.length>1?'sirven':'sirve'} <strong>${rs.length} ruta${rs.length>1?'s':''}</strong>. Tocá una para ver el detalle.`}</p>${chips(rs)}`;
  fRes.classList.add('show'); renderMine();
}
function showNone(q){ fRes.innerHTML=`<div class="none"><strong>No encontramos «${esc(q)}» entre las ${COLS.length} colonias atendidas.</strong><br>Puede que ninguna ruta pase por ahí. Probá otro nombre, o mirá en el <a href="#/mapa">mapa</a> las isócronas a pie.</div>`; fRes.classList.add('show'); }
function pick(i){ const c=fItems[i]; if(!c) return; fIn.value=c.n; closeList(); showCol(c); }
fIn.addEventListener('input',()=>{ const q=fIn.value.trim(); if(!q){ openList([]); fRes.classList.remove('show'); return; } const m=searchCols(q); openList(m); if(!m.length) showNone(q); else fRes.classList.remove('show'); });
fIn.addEventListener('keydown',e=>{
  if(!fList.classList.contains('open')){ if(e.key==='Enter'){ const m=searchCols(fIn.value); if(m.length){ fItems=m; pick(0); } } return; }
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); fAct=(fAct+(e.key==='ArrowDown'?1:-1)+fItems.length)%fItems.length; $$('[role=option]',fList).forEach((o,i)=>o.setAttribute('aria-selected',String(i===fAct))); fIn.setAttribute('aria-activedescendant','fo'+fAct); $('#fo'+fAct).scrollIntoView({block:'nearest'}); }
  else if(e.key==='Enter'){ e.preventDefault(); pick(fAct<0?0:fAct); } else if(e.key==='Escape') closeList();
});
fList.addEventListener('mousedown',e=>{ const o=e.target.closest('[role=option]'); if(o){ e.preventDefault(); pick(+o.dataset.i); } });
fList.addEventListener('touchstart',e=>{ const o=e.target.closest('[role=option]'); if(o){ e.preventDefault(); pick(+o.dataset.i); } },{passive:false});
document.addEventListener('click',e=>{ if(!e.target.closest('.fbox')) closeList(); });
(function(){ const EJ=['Kennedy','Miraflores','Villanueva','Centro de Tegucigalpa']; let ex=EJ.map(q=>searchCols(q)[0]).filter(Boolean); if(ex.length<3) ex=COLS.filter(c=>c.r.length<ROUTES.length).sort((a,b)=>b.r.length-a.r.length).slice(0,4);
  const t=$('#fTry'); ex.forEach(c=>{ const b=document.createElement('button'); b.type='button'; b.textContent=c.n.replace(/^(Col\.|Bo\.|Res\.|Urb\.)\s*/i,''); b.title=c.n; b.addEventListener('click',()=>{ fIn.value=c.n; showCol(c); closeList(); }); t.appendChild(b); }); })();

/* Ubicación → colonia, rutas y parada más cercana */
async function locateFlow(btn){
  if(btn) btn.classList.add('busy');
  try{
    const c=await getPos(); const a=await analyze(c.longitude,c.latitude); PUM.lastFix=a;
    const walk=m=>Math.max(1,Math.round(m/80));
    let h='';
    if(a.col){ const rs=a.col.r.map(r=>RBY[r]).filter(Boolean); store.set('col',a.col.n); renderMine();
      h=`<h3>📍 Estás en ${esc(a.col.n)}</h3><p class="sub">Te ${rs.length>1?'sirven':'sirve'} <strong>${rs.length} ruta${rs.length>1?'s':''}</strong>. Parada más cercana: <strong>${esc(a.stop.s.n)}</strong> (${fmt(a.stop.d)} m · ≈ ${walk(a.stop.d)} min a pie).</p>${chips(rs)}`; }
    else { const r=RBY[a.near.r]; h=`<h3>📍 Ubicación encontrada</h3><p class="sub">Tu ubicación no está en una colonia atendida. La ruta más cercana es la <strong>Ruta ${r.r} · ${esc(r.n)}</strong>, a ${fmt(a.near.d)} m (≈ ${walk(a.near.d)} min a pie). Parada más cercana: <strong>${esc(a.stop.s.n)}</strong> (${fmt(a.stop.d)} m).</p>${chips([r])}`; }
    fRes.innerHTML=h; fRes.classList.add('show'); fIn.value=a.col?a.col.n:''; fRes.scrollIntoView({behavior:reduce?'auto':'smooth',block:'nearest'});
  }catch(e){ const denied=e&&e.code===1; toast(denied?'Permiso de ubicación denegado. Podés escribir tu colonia.':'No se pudo obtener tu ubicación. Probá escribir tu colonia.',{ms:4500}); }
  finally{ if(btn) btn.classList.remove('busy'); }
}
$('#fLoc').addEventListener('click',e=>locateFlow(e.currentTarget));

/* ---------- INICIO: Mi ruta, indicadores ---------- */
function fav(){ return store.get('fav',null); }
function renderMine(){
  const f=fav(), o=f&&RBY[f], cn=store.get('col',null), c=cn&&COLS.find(x=>x.n===cn); let h='';
  if(o) h+=`<div class="card mine" style="--c:${o.c}"><div class="num">${o.r}</div><div><h3>Mi ruta · ${esc(o.n)}</h3><p>${fmt(o.km,1)} km · ${o.nc} colonias · ${o.stops.length} paradas</p></div><div class="acts"><button class="btn btn-blue btn-sm" data-go="#/mapa/${o.r}">Mapa</button><button class="btn btn-ghost btn-sm" data-go="#/ruta/${o.r}">Detalle</button></div></div>`;
  else h+=`<div class="card empty-mine"><svg class="ic"><use href="#i-star"/></svg><p><b style="color:var(--blue)">Guardá tu ruta favorita</b><br>Abrí una ruta y tocá ★ para tenerla siempre a un toque, incluso sin internet.</p></div>`;
  if(c) h+=`<div class="card" style="margin-top:.6rem"><p class="mut" style="font-size:.78rem">Tu colonia</p><b style="color:var(--blue)">${esc(c.n)}</b><div class="bd" style="display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.4rem">${c.r.map(r=>`<a href="#/ruta/${r}" style="text-decoration:none">${bdg(r)}</a>`).join('')}</div></div>`;
  $('#mineBox').innerHTML=`<h2 style="font-size:1.05rem;font-weight:900;color:var(--blue);margin-bottom:.6rem;display:flex;gap:.5rem;align-items:center"><span style="width:5px;height:1.05em;border-radius:3px;background:var(--gold);display:inline-block"></span>Mis datos</h2>`+h;
}
const KPIS=[
  {n:ROUTES.length,u:'rutas',l:`${fmt(TOTKM,2)} km de recorrido`,s:'Tegucigalpa y Comayagüela',g:0},
  {n:COLS.length,u:'colonias',l:`${fmt(COLS.length/TOTAL*100,2)}% del Distrito Central`,s:`De ${TOTAL} oficiales`,g:1},
  {n:D.stops.length,u:'paradas',l:'Paradas tentativas',s:'Georreferenciadas',g:0},
  {n:20000,p:'~',l:'Estudiantes beneficiados',s:'43.4% de cobertura (matrícula 46,093)',g:1},
  {t:'15·30·60',u:'min',l:'Isócronas a pie',s:'Caminata modelada con OSRM',g:0}
];
function renderKpis(){ $('#kpis').innerHTML=KPIS.map(k=>`<div class="kpi${k.g?' g':''}"><b>${k.t?esc(k.t):`${k.p||''}<span class="cnt" data-n="${k.n}">${fmt(k.n)}</span>`}${k.u?` <small>${k.u}</small>`:''}</b><span>${esc(k.l)}</span><i>${esc(k.s)}</i></div>`).join(''); }
function animateKpis(){ if(reduce) return; $$('.cnt').forEach(c=>{ const n=+c.dataset.n, t0=performance.now(); c.textContent='0'; (function st(now){ const p=Math.min((now-t0)/1300,1); c.textContent=fmt(Math.round(n*(1-Math.pow(1-p,3)))); if(p<1) requestAnimationFrame(st); })(t0); }); }

/* ---------- RUTAS: lista ---------- */
let rSort='num', rQ='';
function renderRutas(animate){
  const toks=norm(rQ).split(' ').filter(Boolean); const fv=fav();
  let list=ROUTES.map(r=>{ if(!toks.length) return {r}; const hay=norm(`ruta ${r.r} ${r.n}`), hit=r.cols.find(c=>toks.every(t=>c.k.includes(t))); return (toks.every(t=>hay.includes(t))||hit)?{r,hit:toks.every(t=>hay.includes(t))?null:hit}:null; }).filter(Boolean);
  const cmp={num:(a,b)=>a.r.r.localeCompare(b.r.r),km:(a,b)=>b.r.km-a.r.km,col:(a,b)=>b.r.nc-a.r.nc,stops:(a,b)=>b.r.stops.length-a.r.stops.length||a.r.r.localeCompare(b.r.r)}[rSort];
  list.sort(cmp); $('#rCount').textContent=`Mostrando ${list.length} de ${ROUTES.length} rutas`;
  $('#rGrid').innerHTML=list.length?list.map(({r,hit},i)=>`<a class="rcard" href="#/ruta/${r.r}" style="--c:${r.c};--i:${animate?i:0}">${fv===r.r?'<span class="star"><svg class="ic"><use href="#i-star"/></svg></span>':''}${routeSvg(r.r,96,72)}<div><h3><span class="rn">${r.r}</span>${esc(r.n)}</h3><div class="st"><span><b>${fmt(r.km,1)}</b> km</span><span><b>${r.nc}</b> colonias</span><span><b>${r.stops.length}</b> paradas</span></div>${hit?`<div class="st">Pasa por: ${esc(hit.n)}</div>`:`<div class="bar"><div data-w="${(r.pct/MAXPCT*100).toFixed(0)}"></div></div>`}</div></a>`).join(''):'<p class="mut" style="text-align:center;padding:2rem">No hay rutas que coincidan.</p>';
  requestAnimationFrame(()=>requestAnimationFrame(()=>$$('#rGrid .bar div').forEach(b=>b.style.width=b.dataset.w+'%')));
}
$('#rSearch').addEventListener('input',e=>{ rQ=e.target.value; renderRutas(false); });
$('#rSort').addEventListener('click',e=>{ const b=e.target.closest('.fchip'); if(!b) return; rSort=b.dataset.s; $$('#rSort .fchip').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); renderRutas(true); });

/* ---------- RUTA: detalle ---------- */
function shareText(o){ return `Ruta ${o.r} · ${o.n} (transporte gratuito UNAH): ${fmt(o.km,2)} km, ${o.nc} colonias. Mirala aquí 👉 ${location.origin}${location.pathname}#/ruta/${o.r}`; }
async function share(title,text,url){ if(navigator.share){ try{ await navigator.share({title,text,url}); return; }catch(e){ if(e&&e.name==='AbortError') return; } } window.open('https://wa.me/?text='+encodeURIComponent(text+(url&&!text.includes(url)?' '+url:'')),'_blank','noopener'); }
function renderDetail(r){
  const o=RBY[r], isFav=fav()===r;
  $('#v-ruta').innerHTML=`<div class="dhead" style="--c:${o.c}"><a class="back" href="#/rutas"><svg class="ic"><use href="#i-left"/></svg>Rutas</a><div class="rnum">Ruta ${o.r}</div><h1>${esc(o.n)}</h1>${routeSvg(o.r,360,150,{cls:'dsvg',stops:true,pad:12})}</div>
  <div class="dstats"><div><b>${fmt(o.km,2)}</b><span>km</span></div><div><b>${o.nc}</b><span>colonias</span></div><div><b>${o.stops.length}</b><span>paradas</span></div><div><b>${fmt(o.pct,1)}%</b><span>cobertura</span></div></div>
  <div class="wrap" style="--c:${o.c}"><div class="dacts"><button class="btn btn-blue" data-go="#/mapa/${o.r}"><svg class="ic"><use href="#i-map"/></svg>Ver en el mapa</button><button class="btn btn-ghost" id="dFav" aria-pressed="${isFav}"><svg class="ic" ${isFav?'style="fill:var(--gold)"':''}><use href="#i-star"/></svg>${isFav?'Es mi ruta':'Guardar como mi ruta'}</button><button class="btn btn-ghost" id="dShare"><svg class="ic"><use href="#i-share"/></svg>Compartir</button></div>
  <div class="sec"><h2>Paradas tentativas</h2>${o.stops.length?`<ol class="timeline" style="list-style:none">${o.stops.map((s,i)=>`<li style="--i:${i}"><span class="ttag ${norm(s.t)==='salida'?'s':''}">${esc(s.t||'Parada')}</span><b>${esc(s.n)}</b><small>${esc(s.d||'')}</small></li>`).join('')}</ol>`:'<div class="card mut" style="font-size:.88rem">Esta ruta aún no tiene paradas tentativas registradas en el mapa.</div>'}</div>
  <div class="sec"><h2>Colonias que atraviesa (${o.nc})</h2><input class="cfilter" id="cFilter" type="search" placeholder="Buscar dentro de esta ruta…" aria-label="Buscar colonia en la ruta"><div class="cchips" id="cChips">${o.cols.map(c=>`<span data-k="${esc(c.k)}">${esc(c.n)}</span>`).join('')}</div></div></div>`;
  $('#dFav').addEventListener('click',()=>{ const on=fav()!==r; store.set('fav',on?r:null); renderMine(); renderDetail(r); toast(on?`Ruta ${r} guardada como tu ruta ⭐`:'Quitaste tu ruta favorita'); });
  $('#dShare').addEventListener('click',()=>share(`Ruta ${o.r} · ${o.n}`,shareText(o),''));
  $('#cFilter').addEventListener('input',e=>{ const q=norm(e.target.value); $$('#cChips span').forEach(s=>s.style.display=s.dataset.k.includes(q)?'':'none'); });
}

/* ---------- MAPA: chips de ruta ---------- */
$('#mChips').innerHTML=`<button class="rc all" data-r="" aria-pressed="true"><i></i>Todas</button>`+ROUTES.map(r=>`<button class="rc" style="--c:${r.c}" data-r="${r.r}" aria-pressed="false"><i></i>${r.r} · ${esc(r.n)}</button>`).join('');
$('#mChips').addEventListener('click',e=>{ const b=e.target.closest('.rc'); if(b) go(b.dataset.r?'#/mapa/'+b.dataset.r:'#/mapa'); });

/* ---------- GUÍA: lista de verificación ---------- */
(function(){ const boxes=$$('#check input'), ready=$('#ready'); const st=store.get('check',[]); const paint=(conf)=>{ const n=boxes.filter(b=>b.checked).length; ready.textContent=n===boxes.length?'🎉 ¡Todo listo para abordar!':`${n} de ${boxes.length} listos`; if(conf&&n===boxes.length) confetti(); };
  boxes.forEach((b,i)=>{ b.checked=!!st[i]; b.addEventListener('change',()=>{ store.set('check',boxes.map(x=>x.checked)); paint(true); }); }); paint(false); })();

/* ---------- MÁS: galería y estado ---------- */
$('#gal').innerHTML=GALERIA.map((g,i)=>`<button data-i="${i}"><img src="assets/img/${g.img}" alt="${esc(g.t)}" loading="lazy" width="400" height="300"><span>${esc(g.t)}</span></button>`).join('');
$('#gal').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; const g=GALERIA[+b.dataset.i]; $('#imgT').textContent=g.t; $('#imgS').src='assets/img/'+g.img; $('#imgS').alt=g.t;
  $('#imgF').innerHTML=`<a class="btn btn-gold btn-sm" href="Mapas_Rutas/${encodeURIComponent(g.f)}" target="_blank" rel="noopener"><svg class="ic"><use href="#i-down"/></svg>Original en alta resolución (${fmt(g.mb,1)} MB · requiere internet)</a>`; dlgImg.showModal(); });
$('#shareApp').addEventListener('click',()=>share('Transporte UNAH','Rutas gratuitas del transporte universitario UNAH: encontrá tu ruta y tu parada, incluso sin internet 👉',location.origin+location.pathname));
function refreshStatus(){ $('#ver').textContent=D.version; $('#onState').textContent=navigator.onLine?'En línea':'Sin conexión'; $('#offState').textContent=PUM.offlineReady?'Sí ✓ (contenido guardado)':'Se activa tras la primera carga'; }
function setNet(){ const on=navigator.onLine; const p=$('#net'); p.classList.toggle('off',!on); $('#netTxt').textContent=on?'En línea':'Sin conexión · app guardada'; }
window.addEventListener('online',()=>{ setNet(); toast('Conexión recuperada'); refreshStatus(); }); window.addEventListener('offline',()=>{ setNet(); toast('Sin conexión: la app sigue funcionando'); refreshStatus(); });

/* ---------- API pública ---------- */
self.PUM={D,RC,ROUTES,RBY,COLS,TOTAL,$,$$,esc,norm,fmt,toast,openDlg,store,go,getGeo,getPos,analyze,routeSvg,bdg,reduce,renderMine,share,setNet,refreshStatus,locateFlow,start(){ renderKpis(); renderMine(); renderRutas(true); setNet(); route(); },offlineReady:false};
})();
