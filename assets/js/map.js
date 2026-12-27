/* Transporte UNAH · módulo del mapa (MapLibre, funciona sin internet) */
(function(){
'use strict';
const P = self.PUM; if(!P) return;
const {RC,RBY,ROUTES,$,$$,esc,fmt,toast,store,bdg} = P;
const BASEPATH = location.origin + location.pathname.replace(/[^/]*$/,'');
const GLYPHS = BASEPATH + 'assets/glyphs/{fontstack}/{range}.pbf';
const HOME = {center:[-87.1960,14.0820], zoom:11.6, pitch:50, bearing:-14};
const UNAH = [-87.1631,14.0846];
const CALLES = 'https://tiles.openfreemap.org/styles/positron';
const S = {sel:null, is3D:true, buses:!P.reduce, base:store.get('base','esq'), iso:0, ready:false, started:false, showing:false, sheet:'peek'};
let map=null, geo=null, bbox={}, tracks=[], prog=[], meMarker=null, styleTimer=null, fix=null;
const desk = ()=>matchMedia('(min-width:900px)').matches;
const FONT = ()=>S.base==='esq'?['NotoSans-Regular']:['Noto Sans Regular'];
const colorMatch = ()=>['match',['get','r'],...Object.entries(RC).flat(),'#003366'];
const styleFor = m=>m==='calles'?CALLES:{version:8,glyphs:GLYPHS,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#e6edf5'}}]};
const loadAll = ()=>geo||(geo=Promise.all(['base','servidas','rutas','paradas','isocronas'].map(n=>P.getGeo(n))).then(a=>{
  const [base,serv,rut,par,iso]=a; bbox={}; tracks=[]; prog=[];
  rut.features.forEach((f,i)=>{ const g=f.geometry, ls=g.type==='LineString'?[g.coordinates]:g.coordinates; let b=[1e9,1e9,-1e9,-1e9];
    ls.forEach(l=>l.forEach(([x,y])=>{ b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)]; }));
    bbox[f.properties.r]=[[b[0],b[1]],[b[2],b[3]]];
    const lg=ls.slice().sort((a,b)=>b.length-a.length)[0]; if(lg&&lg.length>1){ tracks.push({r:f.properties.r,c:lg,v:.0011+(i%4)*.0003}); prog.push((i*.17)%1); } });
  return {base,serv,rut,par,iso}; }).catch(e=>{ geo=null; throw e; }));

/* ---------- arranque ---------- */
function start(){
  if(S.started) return; S.started=true;
  if(!self.maplibregl){ fail('No se pudo cargar la librería del mapa.'); return; }
  try{ maplibregl.setWorkerUrl(BASEPATH+'assets/lib/maplibre-gl-csp-worker.js'); }catch{}
  try{
    map=new maplibregl.Map({container:'map',style:styleFor(S.base),...HOME,pitch:S.is3D?HOME.pitch:0,antialias:true,maxZoom:18.5,minZoom:8.5,attributionControl:{compact:true},localIdeographFontFamily:false});
  }catch(e){ fail('Tu dispositivo no puede mostrar el mapa interactivo. Usá la lista de rutas.'); return; }
  map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-right');
  map.on('style.load',()=>{ clearTimeout(styleTimer); build(); });
  map.on('error', e => {
    const msg = String(e && e.error && e.error.message || '');
    if (msg.includes('Expected value to be of type number')) return;
    console.warn('MapLibre aviso:', e && e.error ? e.error : e);
  });
  if(S.base==='calles') armFallback(5000);
  bindMap();
}
function fail(msg){ $('#mLoad').classList.remove('hide'); $('#mLoad').innerHTML='<div style="max-width:280px">'+esc(msg)+'</div>'; }
function armFallback(ms){
  clearTimeout(styleTimer);
  styleTimer = setTimeout(()=>{
    const el = $('#mLoad');
    if(el) el.classList.add('hide');
    if(!S.ready){
      try { build(); } catch(e) { console.warn(e); }
    }
  }, ms);
}

/* ---------- capas ---------- */
async function build(){
  let d; try{ d=await loadAll(); }catch(e){ fail('No se pudieron cargar los datos del mapa. Abrí la app una vez con internet.'); return; }
  const font=FONT();
  if(S.base==='esq'){
    if(!map.getSource('base')) map.addSource('base',{type:'geojson',data:d.base});
    if(!map.getLayer('base-fill')) map.addLayer({id:'base-fill',type:'fill',source:'base',paint:{'fill-color':'#fafbfd','fill-opacity':.95}});
    if(!map.getLayer('base-line')) map.addLayer({id:'base-line',type:'line',source:'base',paint:{'line-color':'#c3cedd','line-width':['interpolate',['linear'],['zoom'],10,.4,15,1]}});
  }
  if(!map.getSource('iso')) map.addSource('iso',{type:'geojson',data:d.iso});
  if(!map.getLayer('iso-fill')) map.addLayer({id:'iso-fill',type:'fill',source:'iso',layout:{visibility:'none'},paint:{'fill-color':['match',['get','m'],15,'#22c55e',30,'#eab308','#ef4444'],'fill-opacity':.33}});
  if(!map.getLayer('iso-line')) map.addLayer({id:'iso-line',type:'line',source:'iso',layout:{visibility:'none'},paint:{'line-color':['match',['get','m'],15,'#15803d',30,'#a16207','#b91c1c'],'line-width':1.5}});
  if(!map.getSource('serv')) map.addSource('serv',{type:'geojson',data:d.serv});
  if(!map.getLayer('serv')) map.addLayer({id:'serv',type:'fill-extrusion',source:'serv',paint:{'fill-extrusion-color':['step',['coalesce',['get','k'],0],'#fef08a',2,'#facc15',4,'#f97316',6,'#dc2626'],'fill-extrusion-height':['step',['coalesce',['get','k'],0],70,2,160,4,280,6,420],'fill-extrusion-opacity':.86}});
  if(S.base==='esq'&&!map.getLayer('base-lbl')) map.addLayer({id:'base-lbl',type:'symbol',source:'base',minzoom:13.2,layout:{'text-field':['get','n'],'text-font':font,'text-size':10,'text-max-width':7},paint:{'text-color':'#51627a','text-halo-color':'#fff','text-halo-width':1.4}});
  if(!map.getSource('rut')) map.addSource('rut',{type:'geojson',data:d.rut});
  if(!map.getLayer('rut-glow')) map.addLayer({id:'rut-glow',type:'line',source:'rut',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':colorMatch(),'line-width':7,'line-opacity':.25}});
  if(!map.getLayer('rut-line')) map.addLayer({id:'rut-line',type:'line',source:'rut',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':colorMatch(),'line-width':2.8}});
  if(!map.getSource('par')) map.addSource('par',{type:'geojson',data:d.par});
  if(!map.getLayer('par-dot')) map.addLayer({id:'par-dot',type:'circle',source:'par',paint:{'circle-radius':['interpolate',['linear'],['zoom'],10,4.5,15,8],'circle-color':'#fff','circle-stroke-width':3.2,'circle-stroke-color':colorMatch()}});
  if(!map.getLayer('par-lbl')) map.addLayer({id:'par-lbl',type:'symbol',source:'par',minzoom:13.4,layout:{'text-field':['get','n'],'text-font':font,'text-size':11.5,'text-offset':[0,1.2],'text-anchor':'top','text-max-width':9},paint:{'text-color':'#0f2c59','text-halo-color':'#fff','text-halo-width':1.8}});
  if(!map.getSource('bus')) map.addSource('bus',{type:'geojson',data:busGeo()});
  if(!map.getLayer('bus-halo')) map.addLayer({id:'bus-halo',type:'circle',source:'bus',paint:{'circle-radius':11,'circle-color':['get','c'],'circle-opacity':.3}});
  if(!map.getLayer('bus-dot')) map.addLayer({id:'bus-dot',type:'circle',source:'bus',paint:{'circle-radius':5.5,'circle-color':'#fff','circle-stroke-width':2.6,'circle-stroke-color':['get','c']}});
  if(!S.ready){ const el=document.createElement('div'); el.style.cssText='background:#eab308;color:#071630;font-weight:900;font-size:11px;padding:4px 8px;border-radius:7px;border:2px solid #071630;box-shadow:0 4px 12px rgba(0,0,0,.3)'; el.textContent='UNAH · CU'; new maplibregl.Marker({element:el}).setLngLat(UNAH).addTo(map); }
  S.ready=true; $('#mLoad').classList.add('hide');
  applyLayers(); applySel(!S.firstDone&&!!S.sel); S.firstDone=true; legend();
}
function interp(c,t){ const n=c.length-1,s=t*n,i=Math.min(Math.floor(s),n-1),f=s-i,[x1,y1]=c[i],[x2,y2]=c[i+1]; return [x1+(x2-x1)*f,y1+(y2-y1)*f]; }
function busGeo(){ return {type:'FeatureCollection',features:tracks.map((t,i)=>({type:'Feature',properties:{c:RC[t.r]||'#003366',r:t.r},geometry:{type:'Point',coordinates:interp(t.c,prog[i]%1)}})).filter(f=>!S.sel||f.properties.r===S.sel)}; }
(function loop(){ let last=performance.now(); (function f(now){ const dt=Math.min((now-last)/1000,.1); last=now; if(S.ready&&S.buses&&S.showing&&!document.hidden&&map.getSource('bus')){ tracks.forEach((t,i)=>{ prog[i]=(prog[i]+t.v*60*dt)%1; }); map.getSource('bus').setData(busGeo()); } requestAnimationFrame(f); })(last); })();

function vis(id,on){ if(map.getLayer(id)) map.setLayoutProperty(id,'visibility',on?'visible':'none'); }
function applyLayers(){
  if(!S.ready) return; const c=id=>$('#'+id).checked;
  vis('serv',c('cServ')); vis('rut-line',c('cRut')); vis('rut-glow',c('cRut')); vis('par-dot',c('cPar')); vis('par-lbl',c('cPar'));
  vis('iso-fill',c('cIso')); vis('iso-line',c('cIso')); const f=S.iso?['==',['get','m'],S.iso]:null; ['iso-fill','iso-line'].forEach(i=>map.getLayer(i)&&map.setFilter(i,f));
  vis('bus-halo',c('cBus')); vis('bus-dot',c('cBus')); legend();
}
function legend(){
  const sel=S.sel&&RBY[S.sel], p=[];
  if($('#cServ').checked) p.push(sel?`<b>Colonias</b><div><i style="background:${sel.c}"></i>Ruta ${sel.r}</div><div><i style="background:#d5dde8"></i>Otras</div>`:`<b>Rutas por colonia</b><div><i style="background:#fef08a"></i>1</div><div><i style="background:#facc15"></i>2–3</div><div><i style="background:#f97316"></i>4–5</div><div><i style="background:#dc2626"></i>6 o más</div>`);
  if($('#cIso').checked) p.push(`<b>Caminata</b><div><i style="background:#22c55e"></i>15 min</div><div><i style="background:#eab308"></i>30 min</div><div><i style="background:#ef4444"></i>60 min</div>`);
  $('#legend').innerHTML=p.join('<hr style="border:0;border-top:1px solid #e2e8f0;margin:.3rem 0">'); $('#legend').hidden=!p.length;
}

/* ---------- selección de ruta ---------- */
function applySel(fit){
  const sel=S.sel&&RBY[S.sel]; updateChips(); legend();
  if(sel) renderSheetRoute(sel); else if(fix) renderSheetLoc(fix); else hideSheet();
  if(!S.ready) return;
  const nd=sel?`,${sel.r},`:null;
  map.setPaintProperty('serv','fill-extrusion-color',sel?['case',['in',nd,['get','rs']],sel.c,'#d5dde8']:['step',['coalesce',['get','k'],0],'#fef08a',2,'#facc15',4,'#f97316',6,'#dc2626']);
  map.setPaintProperty('serv','fill-extrusion-height',sel?['case',['in',nd,['get','rs']],['step',['coalesce',['get','k'],0],70,2,160,4,280,6,420],8]:['step',['coalesce',['get','k'],0],70,2,160,4,280,6,420]);
  map.setPaintProperty('rut-line','line-opacity',sel?['case',['==',['get','r'],sel.r],1,.1]:1);
  map.setPaintProperty('rut-glow','line-opacity',sel?['case',['==',['get','r'],sel.r],.35,.06]:.25);
  map.setPaintProperty('rut-line','line-width',sel?['case',['==',['get','r'],sel.r],5,2]:2.8);
  map.setPaintProperty('par-dot','circle-opacity',sel?['case',['==',['get','r'],sel.r],1,.15]:1);
  map.setPaintProperty('par-dot','circle-stroke-opacity',sel?['case',['==',['get','r'],sel.r],1,.15]:1);
  map.getSource('bus').setData(busGeo());
  if(fit){ if(sel&&bbox[sel.r]) map.fitBounds(bbox[sel.r],{padding:{top:40,bottom:desk()?40:170,left:desk()?420:30,right:60},maxZoom:14.5,duration:1100}); else map.flyTo({...HOME,pitch:S.is3D?HOME.pitch:0,bearing:S.is3D?HOME.bearing:0,duration:1100}); }
}
function updateChips(){ const bar=$('#mChips'); $$('#mChips .rc').forEach(b=>{ const on=(b.dataset.r||null)===(S.sel||null); b.setAttribute('aria-pressed',String(on)); if(on&&bar.scrollTo) bar.scrollTo({left:Math.max(0,b.offsetLeft-(bar.clientWidth-b.offsetWidth)/2),behavior:P.reduce?'auto':'smooth'}); }); }

/* ---------- hoja inferior ---------- */
const sheet=$('#sheet'), sbody=$('#sheetBody'), grab=$('#grab');
function setSheet(st){ S.sheet=st; if(!desk()) sheet.style.setProperty('--y',st==='full'?'0px':'calc(100% - 118px)'); }
function hideSheet(){ sheet.classList.add('empty'); }
function showSheet(){ sheet.classList.remove('empty'); setSheet(S.sheet); }
function renderSheetRoute(o){
  const isFav=P.store.get('fav',null)===o.r;
  sbody.style.setProperty('--c',o.c);
  sbody.innerHTML=`<h3><span class="rn" style="--c:${o.c};background:${o.c};color:#fff;padding:.1rem .5rem;border-radius:7px;font-size:.78rem;margin-right:.4rem">${o.r}</span>${esc(o.n)}</h3>
  <div class="row"><span><b>${fmt(o.km,2)}</b> km</span><span><b>${o.nc}</b> colonias</span><span><b>${o.stops.length}</b> paradas</span></div>
  <div class="btns"><a class="btn btn-blue btn-sm" href="#/ruta/${o.r}">Ver detalle</a><button class="btn btn-ghost btn-sm" data-act="fav">${isFav?'★ Mi ruta':'☆ Guardar'}</button><button class="btn btn-ghost btn-sm" data-act="share">Compartir</button></div>
  <h5>Paradas tentativas</h5>${o.stops.length?`<ol class="timeline" style="list-style:none">${o.stops.map((s,i)=>`<li style="--i:${i}"><span class="ttag ${P.norm(s.t)==='salida'?'s':''}">${esc(s.t||'Parada')}</span><b>${esc(s.n)}</b><small>${esc(s.d||'')}</small><button class="btn btn-ghost btn-sm" style="margin-top:.35rem" data-fly="${s.x},${s.y}">Ver en el mapa</button></li>`).join('')}</ol>`:'<p class="mut" style="font-size:.85rem">Esta ruta aún no tiene paradas registradas.</p>'}
  <h5>Colonias que atiende</h5><div class="cchips">${o.cols.slice(0,30).map(c=>`<span>${esc(c.n)}</span>`).join('')}${o.cols.length>30?`<a href="#/ruta/${o.r}" style="font-size:.76rem;font-weight:800">+${o.cols.length-30} más</a>`:''}</div>`;
  showSheet();
}
function renderSheetLoc(a){
  const walk=m=>Math.max(1,Math.round(m/80)); const rs=a.col?a.col.r.map(r=>RBY[r]).filter(Boolean):[RBY[a.near.r]];
  sbody.style.setProperty('--c','#0f2c59');
  sbody.innerHTML=`<h3>📍 ${a.col?'Estás en '+esc(a.col.n):'Tu ubicación'}</h3><p class="mut" style="font-size:.84rem;margin:.3rem 0 .5rem">${a.col?`Te ${rs.length>1?'sirven':'sirve'} <b>${rs.length}</b> ruta${rs.length>1?'s':''}.`:`No estás en una colonia atendida. Ruta más cercana: <b>${rs[0].r}</b> a ${fmt(a.near.d)} m.`} Parada más cercana: <b>${esc(a.stop.s.n)}</b> · ${fmt(a.stop.d)} m (≈ ${walk(a.stop.d)} min a pie).</p>
  <div class="btns"><button class="btn btn-blue btn-sm" data-fly="${a.stop.s.x},${a.stop.s.y}">Ver parada</button></div>
  <h5>Rutas para vos</h5><div class="rchips">${rs.map(r=>`<a class="rchip" style="--c:${r.c};text-decoration:none;color:inherit" href="#/mapa/${r.r}"><div><b>Ruta ${r.r}</b><span>${esc(r.n)} · ${fmt(r.km,1)} km</span></div><em>Ver →</em></a>`).join('')}</div>`;
  showSheet();
}
sbody.addEventListener('click',e=>{
  const f=e.target.closest('[data-fly]'); if(f&&map){ const [x,y]=f.dataset.fly.split(',').map(Number); setSheet('peek'); map.flyTo({center:[x,y],zoom:16,pitch:S.is3D?55:0,duration:1000}); return; }
  const a=e.target.closest('[data-act]'); if(!a) return; const o=RBY[S.sel]; if(!o) return;
  if(a.dataset.act==='fav'){ const on=P.store.get('fav',null)!==o.r; P.store.set('fav',on?o.r:null); P.renderMine(); renderSheetRoute(o); toast(on?`Ruta ${o.r} guardada como tu ruta ⭐`:'Quitaste tu ruta favorita'); }
  else P.share(`Ruta ${o.r} · ${o.n}`,`Ruta ${o.r} · ${o.n} (transporte gratuito UNAH): ${fmt(o.km,2)} km, ${o.nc} colonias. Mirala aquí 👉 ${location.origin}${location.pathname}#/ruta/${o.r}`,'');
});
(function drag(){ let y0=0,base=0,moved=false,H=0,id=null;
  const maxY=()=>Math.max(0,H-118);
  grab.addEventListener('pointerdown',e=>{ if(desk()) return; id=e.pointerId; grab.setPointerCapture(id); y0=e.clientY; H=sheet.offsetHeight; base=S.sheet==='full'?0:maxY(); moved=false; sheet.classList.add('drag'); });
  grab.addEventListener('pointermove',e=>{ if(id!==e.pointerId) return; const dy=e.clientY-y0; if(Math.abs(dy)>6) moved=true; sheet.style.setProperty('--y',Math.min(maxY(),Math.max(0,base+dy))+'px'); });
  const end=e=>{ if(id!==e.pointerId) return; sheet.classList.remove('drag'); const cur=parseFloat(getComputedStyle(sheet).getPropertyValue('--y'))||0; id=null;
    if(!moved) setSheet(S.sheet==='full'?'peek':'full'); else setSheet(cur<maxY()/2?'full':'peek'); };
  grab.addEventListener('pointerup',end); grab.addEventListener('pointercancel',end);
})();

/* ---------- eventos del mapa ---------- */
function bindMap(){
  const pop=(ll,h)=>new maplibregl.Popup({offset:8,maxWidth:'260px'}).setLngLat(ll).setHTML(h).addTo(map);
  const q=(g,id)=>(map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none')?map.queryRenderedFeatures(g,{layers:[id]}):[];
  map.on('click',e=>{
    const bb=[[e.point.x-6,e.point.y-6],[e.point.x+6,e.point.y+6]];
    const st=q(bb,'par-dot')[0];
    if(st){ const p=st.properties; return pop(st.geometry.coordinates,`<div class="pp"><h4>${esc(p.n)}</h4>${bdg(p.r)} <span class="bdg" style="--c:#0f2c59">${esc(p.t||'Parada')}</span><p class="mut" style="margin-top:.35rem;font-size:.76rem">${esc(p.d||'')}</p></div>`); }
    const ln=q(bb,'rut-line')[0];
    if(ln){ const r=RBY[ln.properties.r]; if(r) return pop(e.lngLat,`<div class="pp"><h4>Ruta ${r.r} · ${esc(r.n)}</h4><div class="mut" style="font-size:.78rem">${fmt(r.km,2)} km · ${r.nc} colonias</div><div class="bd"><a class="btn btn-blue btn-sm" style="margin-top:.4rem" href="#/mapa/${r.r}">Resaltar</a> <a class="btn btn-ghost btn-sm" style="margin-top:.4rem" href="#/ruta/${r.r}">Detalle</a></div></div>`); }
    const co=q(e.point,'serv')[0];
    if(co){ const p=co.properties, rs=String(p.rs).split(',').filter(Boolean); pop(e.lngLat,`<div class="pp"><h4>${esc(p.n)}</h4><div class="mut" style="font-size:.78rem">${p.k} ruta${p.k>1?'s':''} pasan por aquí</div><div class="bd">${rs.map(r=>`<a href="#/ruta/${r}" style="text-decoration:none">${bdg(r)}</a>`).join('')}</div></div>`); }
  });
  ['par-dot','rut-line','serv'].forEach(l=>{ map.on('mouseenter',l,()=>map.getCanvas().style.cursor='pointer'); map.on('mouseleave',l,()=>map.getCanvas().style.cursor=''); });
}

/* ---------- botones ---------- */
$('#fLay').addEventListener('click',e=>{ const p=$('#layPanel'); p.hidden=!p.hidden; e.currentTarget.setAttribute('aria-pressed',String(!p.hidden)); });
['cServ','cRut','cPar','cIso','cBus'].forEach(id=>$('#'+id).addEventListener('change',()=>{ if(id==='cIso') $('#isoSeg').hidden=!$('#cIso').checked; if(id==='cBus') S.buses=$('#cBus').checked; applyLayers(); }));
$('#isoSeg').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; S.iso=+b.dataset.m; $$('#isoSeg button').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); applyLayers(); });

function setBase(m, silent) {
  if (m === S.base && !silent) return;
  if (m === 'calles' && !navigator.onLine) {
    toast('El fondo de calles necesita internet');
    return;
  }
  S.base = m;
  store.set('base', m);
  $$('#baseSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.b === m)));
  if (!map) return;

  const loadEl = $('#mLoad');
  if (loadEl) {
    loadEl.classList.remove('hide');
    loadEl.innerHTML = '<div class="spin"></div>Cambiando fondo...';
  }

  S.ready = false;
  clearTimeout(styleTimer);

  styleTimer = setTimeout(() => {
    if (loadEl) loadEl.classList.add('hide');
    if (!S.ready) {
      try { build(); } catch (e) { console.warn(e); }
    }
  }, 5000);

  try {
    map.setStyle(styleFor(m));
  } catch (err) {
    clearTimeout(styleTimer);
    if (loadEl) loadEl.classList.add('hide');
    console.warn('Error al cambiar estilo:', err);
  }
}

$('#baseSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b && b.dataset.b) setBase(b.dataset.b, false);
});
$$('#baseSeg button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.b===S.base)));
$('#cBus').checked=S.buses;
$('#f3d').addEventListener('click',e=>{ S.is3D=!S.is3D; e.currentTarget.setAttribute('aria-pressed',String(S.is3D)); if(map) map.easeTo({pitch:S.is3D?55:0,bearing:S.is3D?-14:0,duration:900}); });
$('#fReset').addEventListener('click',()=>{ if(!map) return; const sel=S.sel&&bbox[S.sel]; if(sel) map.fitBounds(bbox[sel.r],{padding:60,maxZoom:14.5,duration:900}); else map.flyTo({...HOME,pitch:S.is3D?HOME.pitch:0,duration:900}); });
$('#fMe').addEventListener('click',async e=>{
  const b=e.currentTarget; b.classList.add('busy');
  try{ const c=await P.getPos(); fix=await P.analyze(c.longitude,c.latitude); P.lastFix=fix; if(!S.ready){ toast('El mapa aún se está preparando'); return; }
    if(!meMarker){ const el=document.createElement('div'); el.className='me'; meMarker=new maplibregl.Marker({element:el}); }
    meMarker.setLngLat([fix.lon,fix.lat]).addTo(map); if(S.sel){ S.sel=null; history.replaceState(null,'','#/mapa'); updateChips(); applySel(false); legend(); }
    renderSheetLoc(fix); setSheet('peek'); map.flyTo({center:[fix.lon,fix.lat],zoom:14.8,pitch:S.is3D?50:0,duration:1100});
  }catch(err){ toast(err&&err.code===1?'Permiso de ubicación denegado':'No se pudo obtener tu ubicación',{ms:4000}); }
  finally{ b.classList.remove('busy'); }
});

/* ---------- API ---------- */
P.map={
  onShow(arg){ S.showing=true; S.sel=arg&&RBY[arg]?arg:null; start(); if(S.sel) fix=null;
    if(S.ready) applySel(true); else { updateChips(); if(S.sel) renderSheetRoute(RBY[S.sel]); else hideSheet(); }
    requestAnimationFrame(()=>{ if(map){ map.resize(); } }); },
  hide(){ S.showing=false; }
};
window.addEventListener('hashchange',()=>{ if(!/^#\/mapa/.test(location.hash)) S.showing=false; });
})();
