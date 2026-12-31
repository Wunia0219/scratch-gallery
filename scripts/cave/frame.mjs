import {snapshot,restore} from '../../src/cave/save.mjs'
// Only non-secret game data crosses this dedicated port.
export function bindGame(vm,port,{account,data,resume}){
 const stage=vm.runtime.getTargetForStage(),vars=stage.variables
 const read=k=>Number(vars['var:'+k].value)
 const send=(type,data)=>port.postMessage({type,data})
 let boot=true,resuming=false,prev=0,lastPause=false,lastSave=0,latest=data
 const store=()=>{
  if(!account)return
  try{
   const mode=read('局面')
   if(mode===1||mode===2||mode===3){
    latest=snapshot(stage)
    send('save',latest)
    lastSave=Date.now()
   }
  }catch{send('invalid')}
 }
 function onFrame(){
  const mode=read('局面')
  if(boot){
   if(mode!==5)return
   boot=false
   if(matchMedia('(pointer: coarse)').matches)vars['var:觸控模式'].value=1
   if(latest)restore(stage,latest,resume)
   if(resume){resume=false;resuming=true;return}
   send('ready')
  }
  if(resuming){
   if(mode!==1)return
   resuming=false;prev=1;lastPause=true;lastSave=Date.now();send('ready');send('mode',mode)
  }
  const paused=read('已暫停')===1
  if(mode===1&&((prev!==1&&prev!==6)||(paused&&!lastPause)||(!paused&&Date.now()-lastSave>=30000)))store()
  if(mode!==prev&&(mode===2||mode===3))store()
  if(mode!==prev)send('mode',mode)
  prev=mode;lastPause=paused
 }
 const request=()=>{
  if(read('局面')===1&&!read('已暫停')&&!read('全畫面地圖已開'))vars['var:暫停請求'].value=1
  store()
 }
 port.onmessage=({data:cmd})=>{
  if(cmd==='exit'||cmd==='manual'){
   if(!boot&&!resuming)request()
   send('flushed',cmd)
  }
 }
 const hidden=()=>{if(document.hidden&&!boot&&!resuming)request()}
 document.addEventListener('visibilitychange',hidden)
 vm.runtime.on('PROJECT_START',()=>{boot=true;prev=0;lastPause=false})
 vm.runtime.on('AFTER_EXECUTE',onFrame)
 return ()=>{document.removeEventListener('visibilitychange',hidden);vm.runtime.off('AFTER_EXECUTE',onFrame);port.close()}
}
