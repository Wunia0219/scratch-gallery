import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {valid} from '../../src/cave/save.mjs'
const random=()=>randomBytes(32).toString('hex')
const hash=s=>createHash('sha256').update(s).digest('hex')
const derive=(password,salt)=>new Promise((resolve,reject)=>scrypt(password,salt,32,{N:16384,r:8,p:5},
 (error,key)=>error?reject(error):resolve(key)))
const reply=(status,obj)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const fail=(status,error)=>reply(status,{error})
const stale=()=>fail(409,'另一台裝置已有更新的存檔。請重新登入讀取，這次的進度尚未儲存。')
const denied=()=>fail(401,'登入已過期，請重新登入。')
const maxBytes=65536
async function read(req){
 const reader=req.body?.getReader()
 if(!reader)return null
 let length=0,parts=[]
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  length+=value.byteLength
  if(length>maxBytes){await reader.cancel();return null}
  parts.push(value)
 }
 return JSON.parse(Buffer.concat(parts).toString('utf8'))
}
export async function handle(req,env){
 const url=new URL(req.url)
 if(url.origin!==env.CAVE_ORIGIN||req.headers.get('origin')!==url.origin||
    req.method!=='POST'||req.headers.get('content-type')!=='application/json')return fail(403,'請從遊戲頁面進入。')
 const op=url.pathname.match(/^\/api\/cave\/(register|login|logout|save)$/)?.[1]
 if(!op)return fail(404,'找不到服務。')
 const b=await read(req).catch(()=>null)
 if(!b||typeof b!=='object'||Array.isArray(b))return fail(400,'無法讀取資料。')
 const db=env.CAVE_DB, now=Date.now()
 const stmt=(q,...args)=>db.prepare(q).bind(...args)
 async function allowed(scope,max,window){
  const row=await stmt('INSERT INTO cave_limits(scope,hits,until_ts) VALUES(?,1,?) ON CONFLICT(scope) DO UPDATE SET hits=CASE WHEN until_ts<=? THEN 1 ELSE hits+1 END, until_ts=CASE WHEN until_ts<=? THEN excluded.until_ts ELSE until_ts END RETURNING hits',scope,now+window,now,now).first()
  return row.hits<=max
 }
 if(op==='login'||op==='register'){
  const name=typeof b.name==='string'?b.name.normalize('NFKC').trim().toLowerCase():''
  if(!/^[a-z0-9_\p{Script=Han}]{3,20}$/u.test(name)||typeof b.password!=='string'||
    [...b.password].length<8||[...b.password].length>128||!b.password.trim())return fail(400,'帳號請用 3 至 20 個中英文字、數字或底線，密碼請用 8 至 128 個字。')
  const ip=req.headers.get('cf-connecting-ip')||'local'
  if(!await allowed('ip:'+hash(ip),60,600000)||!await allowed('name:'+hash(name),10,600000))
    return fail(429,'嘗試次數太多，請過十分鐘再試。')
  await stmt('DELETE FROM cave_limits WHERE until_ts<=?',now).run()
  await stmt('DELETE FROM cave_sessions WHERE expires<=?',now).run()
  let user=await stmt('SELECT * FROM cave_players WHERE name=?',name).first()
  const salt=user?.salt||random(), verifier=await derive(b.password,salt)
  if(op==='register'){
   user=await stmt('INSERT INTO cave_players(id,name,salt,verifier) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING RETURNING *',
    random(),name,salt,verifier.toString('hex')).first()
   if(!user)return fail(409,'這個帳號已有人使用，請換一個。')
  }else if(!user||!timingSafeEqual(Buffer.from(user.verifier,'hex'),verifier))return fail(401,'帳號或密碼不正確。')
  const token=random()
  await stmt('INSERT INTO cave_sessions(digest,player,expires) VALUES(?,?,?)',hash(token),user.id,now+8*3600000).run()
  return reply(200,{token,name,revision:user.revision,data:JSON.parse(user.saved),updated:user.updated})
 }
 const token=req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
 if(!token)return denied()
 const digest=hash(token)
 if(op==='logout'){
  await stmt('DELETE FROM cave_sessions WHERE digest=?',digest).run()
  return reply(200,{ok:true})
 }
 if(!valid(b.data)||!Number.isSafeInteger(b.revision)||b.revision<0)return fail(400,'存檔內容不完整，請重試。')
 const player=(await stmt('SELECT player FROM cave_sessions WHERE digest=? AND expires>?',digest,now).first())?.player
 if(!player)return denied()
 if(!await allowed('save:'+player,30,60000))return fail(429,'存檔較頻繁，請稍後再試。')
 const saved=await stmt('UPDATE cave_players SET saved=?,revision=revision+1,updated=? WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM cave_sessions WHERE digest=? AND expires>?) RETURNING revision,updated',
   JSON.stringify(b.data),now,player,b.revision,digest,now).first()
 return saved?reply(200,saved):stale()
}
export default {async fetch(request,env){
 try{return await handle(request,env)}catch{return fail(503,'暫時無法連線，請稍後再試。')}
}}
