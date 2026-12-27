/* Transporte UNAH · arranque: splash, instalación, service worker y actualizaciones */
(function(){
'use strict';
const P=self.PUM, {$,toast}=P;
P.start();

/* Pantalla de bienvenida */
setTimeout(()=>{ const s=$('#splash'); if(!s) return; s.classList.add('out'); setTimeout(()=>s.remove(),650); },950);

/* Instalación (Android/Chrome y guía para iPhone) */
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream;
let deferred=null; const btn=$('#btnInstall');
function iosHelp(){ P.openDlg('Instalar en iPhone / iPad','<ol><li>Abrí esta página en <b>Safari</b>.</li><li>Tocá el botón <b>Compartir</b> (cuadro con flecha ⬆).</li><li>Elegí <b>«Agregar a pantalla de inicio»</b>.</li><li>Tocá <b>Agregar</b>. ¡Listo! Se abre como una app y sin internet.</li></ol>'); }
function install(){ if(deferred){ deferred.prompt(); deferred.userChoice.finally(()=>{ deferred=null; btn.hidden=true; renderPromo(); }); } else if(isIOS) iosHelp(); }
function renderPromo(){
  const box=$('#promoBox'); if(standalone||(!deferred&&!isIOS)){ box.innerHTML=''; return; }
  box.innerHTML='<div class="promo"><img src="assets/icons/icon-192.png" alt="" width="54" height="54"><div><h3>Instalá la app</h3><p>Ábrela desde tu pantalla de inicio, sin internet.</p></div><button class="btn btn-gold btn-sm" id="promoBtn">Instalar</button></div>';
  $('#promoBtn').addEventListener('click',install);
}
btn.addEventListener('click',install);
window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); deferred=e; btn.hidden=false; renderPromo(); });
window.addEventListener('appinstalled',()=>{ deferred=null; btn.hidden=true; renderPromo(); toast('¡App instalada! Buscala en tu pantalla de inicio'); });
if(isIOS&&!standalone) btn.hidden=false;
renderPromo();
try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch{}

/* Service worker: uso sin internet + actualizaciones */
if('serviceWorker' in navigator){
  let reg=null, reloading=false, want=false;
  const apply=w=>{ want=true; w.postMessage({type:'SKIP_WAITING'}); };
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(!want||reloading) return; reloading=true; location.reload(); });
  window.addEventListener('load',async()=>{
    try{ reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}); }catch(e){ return; }
    if(reg.active){ P.offlineReady=true; P.refreshStatus(); }
    reg.addEventListener('updatefound',()=>{ const nw=reg.installing; if(!nw) return;
      nw.addEventListener('statechange',()=>{ if(nw.state!=='installed') return;
        if(navigator.serviceWorker.controller) toast('Hay una versión nueva de la app',{label:'Actualizar',ms:0,action:()=>apply(nw)});
        else { P.offlineReady=true; P.refreshStatus(); toast('✓ Lista para usar sin internet',{ms:5000}); } }); });
    if(reg.waiting&&navigator.serviceWorker.controller) toast('Hay una versión nueva de la app',{label:'Actualizar',ms:0,action:()=>apply(reg.waiting)});
  });
  $('#btnUpd').addEventListener('click',async()=>{
    if(!reg) return toast('La app todavía se está preparando');
    if(!navigator.onLine) return toast('Necesitás internet para buscar actualizaciones');
    toast('Buscando actualización…',{ms:1500}); try{ await reg.update(); }catch{}
    setTimeout(()=>{ if(!reg.installing&&!reg.waiting) toast('Ya tenés la última versión ✓'); },1800);
  });
} else { $('#btnUpd').disabled=true; }
})();
