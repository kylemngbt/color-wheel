import {createClient} from '@supabase/supabase-js'
export const colors=['Red','Orange','Yellow','Green','Blue','Violet','Pink']
export const paint=['#BA3548','#FF9955','#FFDC70','#197653','#2965B0','#7544AC','#FF9AC5']
export type Board={revision:number,now:number,turn:string|null,color:string|null,slots:{color:string,name:string|null,until:number|null}[]}
type Action='spin'|'claim'|'snapshot'|'handoff'
const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
export const demo=!url&&!key
const client=demo?null:createClient(url,key)
const store='holidays-v1'
let party=''
export async function connect(refresh:()=>void) {
 if(!client){ window.addEventListener('storage',refresh);return }
 const {data:{session}}=await client.auth.getSession()
 if(!session){
  const {error}=await client.auth.signInAnonymously()
  if(error)throw error
 }
 const token=new URLSearchParams(location.hash.slice(1)).get('invite')
 if(token){
  const {data,error}=await client.rpc('join_party',{p_token:token})
  if(error)throw Error('Check your invite link with the host.')
  localStorage.setItem('party',data)
  history.replaceState(null,'',location.pathname)
 }
 party=localStorage.getItem('party')||''
 if(!party)throw Error('Open the link from your host to join.')
 await client.realtime.setAuth()
 client.channel('party:'+party,{config:{private:true}})
 .on('broadcast',{event:'changed'},refresh).subscribe(status=>{if(status==='SUBSCRIBED')refresh()})
}
export async function request(action:Action,turn?:string|null,name?:string):Promise<Board>{
 if(client){
  const {data,error}=await client.rpc(action,{p_party:party,...(turn?{p_turn:turn}:{}),...(name?{p_name:name}:{})})
  if(error)throw error
  return data
 }
 // Standalone rehearsal. Production selection and validation live in Postgres.
 const b:Board=JSON.parse(localStorage.getItem(store)||'null')??{
  revision:0,turn:null,color:null,slots:colors.map(color=>({color,name:null,until:null}))
 }
 b.now=Date.now()
 const mine=b.slots.find(s=>s.color===b.color)
 if(mine?.until && mine.until<=b.now){mine.until=null;b.color=b.turn=null}
 if(action==='spin'&&!b.turn){
  const free=b.slots.filter(s=>!s.name)
  const slot=free[Math.floor(Math.random()*free.length)]
  if(slot){slot.until=b.now+120000;b.turn=crypto.randomUUID();b.color=slot.color}
 }
 if(turn&&turn===b.turn&&mine){
  if(action==='claim'&&name&&mine.until){mine.name=name;mine.until=null}
  if(action==='handoff'&&mine.name)b.color=b.turn=null
 }
 if(action!=='snapshot'){b.revision++;localStorage.setItem(store,JSON.stringify(b))}
 return b
}
export function reset(){localStorage.removeItem(store);location.reload()}
