import {fields} from './fields.mjs'
const scores=['本次最高分','紀錄影格','紀錄日期','每日最高分','每日紀錄影格']
const lists=['初始朝向','每日奇遇籤','未抽奇遇','本輪待抽地圖','小地圖已走訪',
 '小地圖房間位置','小地圖寬廊位置','小地圖橫廊位置','小地圖縱廊位置',
 '殭屍 X','殭屍 Z','殭屍血量','殭屍方向','受擊時間','殭屍攻擊時間','移動中','殭屍種類','殭屍察覺玩家']
export function day(d=new Date()){
 let m=d.getMonth()+1,y=d.getFullYear()-(m<3?1:0)
 return y*365+Math.floor(y/4)+Math.floor(y/400)-Math.floor(y/100)+Math.floor((((m+9)%12)*153+2)/5)+d.getDate()
}
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const numeric=v=>Number.isFinite(v)&&Math.abs(v)<1e10
const vector=(a,n)=>Array.isArray(a)&&a.length===n
const exact=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
export const value=(run,k)=>run.v[fields.indexOf(k)]
export function valid(data){
 if(!exact(data,['version','scores','run'])||data.version!==21||!vector(data.scores,5)||
    !data.scores.every((v,i)=>int(v,0,i===0||i===3?2000:1e9)))return false
 const c=data.run
 if(c===null)return true
 if(!exact(c,['v','l'])||!vector(c.v,fields.length)||!c.v.every(numeric)||!vector(c.l,lists.length))return false
 const n=k=>value(c,k), count=n('本局殭屍數')
 if(!int(n('地圖編號'),1,96)||!int(n('外觀編號'),1,3)||!int(n('血量'),1,4)||
    !int(n('每日模式'),0,1)||!int(count,11,12)||!int(n('出口路標數'),0,50)||
    !int(n('守門格'),0,2401)||!int(n('遊戲影格'),0,1e9)||!int(n('目前武器'),1,3))return false
 return c.l.every((a,i)=>Array.isArray(a)&&a.every(numeric)&&(
  i===0?a.length===10:i<=2?a.length<=24:i===3?a.length<=96&&a.every(x=>int(x,1,96)):
  i===4?a.length===2401&&a.every(x=>x===0||x===1):i<=8?a.length<=7203&&a.length%3===0:
  a.length===count))
}
export function snapshot(stage,checkpoint=true){
 const get=k=>stage.variables['var:'+k].value
 const data={version:21,scores:scores.map(k=>Number(get(k))),run:null}
 if(checkpoint&&Number(get('局面'))===1&&Number(get('血量'))>0){
  data.run={v:fields.map(k=>Number(get(k))||0),l:lists.map(k=>stage.variables['list:'+k].value.map(Number))}
 }
 if(!valid(data))throw Error('無法辨識這次的探險紀錄')
 return data
}
export function restore(stage,data,resume){
 if(!valid(data))throw Error('存檔版本不符')
 const set=(k,v)=>{stage.variables['var:'+k].value=v}
 if(Number(stage.variables['var:局面'].value)!==5)throw Error('尚未回到主選單')
 scores.forEach((k,i)=>set(k,i>=2&&data.scores[2]!==day()?0:data.scores[i]))
 if(!resume||!data.run)return
 if(value(data.run,'每日模式')&&value(data.run,'日期序號')!==day())throw Error('這次每日挑戰已結束')
 fields.forEach((k,i)=>set(k,data.run.v[i]))
 lists.forEach((k,i)=>{stage.variables['list:'+k].value=data.run.l[i].slice()})
 set('讀檔請求',1)
}
