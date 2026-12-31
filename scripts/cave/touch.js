// Browser adapter for the V22 SB3. Install after the project's load completes.
// Usage in a Gallery player: const detach = attachCaveTouch(scaffolding.vm)
// Call detach() before replacing the project. No network or account access.
function attachCaveTouch(vm, canvas = vm.runtime.renderer.canvas) {
  const stage = vm.runtime.getTargetForStage();
  const slot = name => stage.variables['var:' + name];
  if (!canvas || !slot('雙指輸入')) throw new Error('需要岩窟脫困 V22 的舞台');
  const get = n => Number(slot(n).value);
  const set = (n,value) => { slot(n).value = value };
  const playing = () => get('觸控模式') && get('局面')===1 && !get('已暫停') && !get('全畫面地圖已開');
  const contacts = new Map();
  const oldAction = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  function release(cancel) {
    contacts.clear();
    for(const k of ['左指按下','右指按下','雙指輸入','觸控點擊']) set(k,0);
    if (cancel && playing()) set('取消觸控',1);
  }
  function xy(t) {
    const r = canvas.getBoundingClientRect();
    const scale = Math.min(r.width/480,r.height/360) || 1;
    const clamp = (v,max) => Math.round(Math.max(0,Math.min(v,max)));
    return [clamp((t.clientX-r.left-r.width/2)/scale+240,480),
            clamp((t.clientY-r.top-r.height/2)/scale+180,360)];
  }
  function input(ev) {
    const begin = ev.type==='touchstart', end = ev.type==='touchend';
    const batch=Array.from(ev.changedTouches);
    if (!batch.some(t => contacts.has(t.identifier) || t.target === canvas)) return;
    if (begin && get('局面')===5 && !get('觸控模式') && !manual) {
      set('觸控模式',1);
    }
    if (begin && get('局面')===5 && batch.some(t=> {
        const [x,y]=xy(t);return x>=300 && x<=469 && y>10 && y<60
    })) manual=true;
    if (!playing() && !batch.some(t=>contacts.has(t.identifier))) return;
    if (ev.cancelable) ev.preventDefault();
    ev.stopImmediatePropagation();
    if (ev.type==='touchcancel') { release(true); return; }
    if (!playing()) { release(false); return; }
    set('雙指輸入',1);
    for (const t of batch) {
      if (t.target!==canvas && !contacts.has(t.identifier)) continue;
      const [x,y]=xy(t);
      if (begin) {
        const hand=x>=9 && x<=135 && y>=220 && y<=346?'左指':'右指';
        const free=![...contacts.values()].includes(hand);
        contacts.set(t.identifier,free?hand:null);
        if (free && hand==='右指') {
          set('點按 X',x);set('點按 Y',y);set('觸控點擊',1);
        }
      }
      const hand=contacts.get(t.identifier);
      if (hand) {
        set(hand+' X',x);set(hand+' Y',y);set(hand+'按下',end?0:1);
      }
      if (end) contacts.delete(t.identifier);
    }
    if (!contacts.size) set('雙指輸入',0);
  }
  let manual=false;
  const reset=()=>release(false);
  const interrupt=()=>release(true);
  const hidden=()=>{ if(document.hidden) interrupt() };
  const boundary=()=>{ if(contacts.size && !playing()) release(false) };
  const types=['touchstart','touchmove','touchend','touchcancel'];
  for (const t of types) window.addEventListener(t,input,{capture:true,passive:false});
  window.addEventListener('blur',interrupt);
  window.addEventListener('pagehide',interrupt);
  document.addEventListener('visibilitychange',hidden);
  vm.runtime.on('AFTER_EXECUTE',boundary);
  vm.runtime.on('PROJECT_RUN_STOP',reset);
  return () => {
    reset();
    canvas.style.touchAction=oldAction;
    for (const t of types) window.removeEventListener(t,input,true);
    window.removeEventListener('blur',interrupt);
    window.removeEventListener('pagehide',interrupt);
    document.removeEventListener('visibilitychange',hidden);
    vm.runtime.off('AFTER_EXECUTE',boundary);
    vm.runtime.off('PROJECT_RUN_STOP',reset);
  };
}
if (typeof module!=='undefined' && module.exports) module.exports={attachCaveTouch};
