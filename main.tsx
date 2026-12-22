import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Music} from './Music'
import {chime, easing, ratchet, spinMs} from './sounds'
import {RotateCw,Check,Share2,UsersRound,ChevronDown} from 'lucide-react'
import confetti from 'canvas-confetti'
import {colors,paint,connect,request,demo,reset,type Board} from './party'
import '@fontsource-variable/caveat/index.css'
import '@fontsource-variable/nunito/index.css'
import './style.css'

const step=360/7
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function Wheel({board,angle,spin,disabled}:{board:Board,angle:number,spin:()=>void,disabled:boolean}){
 return <div className="wheel">
 <svg viewBox="-180 -180 360 360" aria-hidden="true">
 <defs>
 <linearGradient id="gold" x2=".28" y2="1"><stop stopColor="#ffedab"/><stop offset=".45" stopColor="#c99238"/><stop offset=".76" stopColor="#ffdf86"/><stop offset="1" stopColor="#b57c25"/></linearGradient>
 <radialGradient id="depth"><stop offset=".7" stopColor="white" stopOpacity=".06"/><stop offset="1" stopOpacity=".15"/></radialGradient>
 </defs>
 <circle r="175" fill="url(#gold)" stroke="#996621"/>
 <circle r="168" fill="#155044" stroke="#916b32"/>
 <g style={{transform:'rotate('+angle+'deg)'}} className="disc">
 {board.slots.map(({color,name,until},i)=>{
 const a=i*step
 return <g key={color} transform={'rotate('+a+')'}>
 <path d="M0 0 L-67.25 -139.65 A155 155 0 0 1 67.25 -139.65Z" fill={paint[i]} stroke="#fff4d9" strokeWidth="2"/>
 <circle cy="-162" r="3.7" fill={name?'#fff3a9':'#c89748'} stroke="#ffda87"/>
 <circle cy="-162" r="1.4" cx="0" fill="#fff5c2" transform="rotate(25.714)"/>
 </g>})}
 <circle r="155" fill="url(#depth)" stroke="#fff1c7" strokeWidth="2"/>
 {board.slots.map(({color,name,until},i)=>{
 const chars=Array.from(name||'')
 return <g key={color} transform={'rotate('+i*step+') translate(0 -105)'}>
 <g className="disc" style={{transform:'rotate('+(-i*step-angle)+'deg)'}} fill={[1,2,6].includes(i)?'#162824':'white'}>
 <text textAnchor="middle" y="6" fontSize={name?14:17} textLength={chars.length>6?65:undefined} lengthAdjust="spacingAndGlyphs" fontWeight="800">{name?(chars.length>8?chars.slice(0,4).join('')+'…'+chars.slice(-2).join(''):name):until?'Held':color}</text>
 {(name||until)&&<text textAnchor="middle" y="-11">{name?'✓':'◷'}</text>}
 </g></g>})}
 </g>
 <circle r="34" fill="url(#gold)" stroke="#956120"/>
 <circle r="28" fill="#fff4d6"/>
 <path fill="#aa7322" d="M0 -23Q2 -3 20 0Q2 3 0 23Q-2 3 -20 0Q-2 -3 0 -23"/>
 <path d="M-16 -166Q-20 -184 0 -184Q20 -184 16 -166L0 -137Z" stroke="#86501c" strokeWidth="2" fill="url(#gold)"/>
 <circle cy="-170" r="5" fill="#fff6cb"/>
 </svg>
 <button aria-label="Spin from the center" disabled={disabled} onClick={spin}/>
 </div>
}
function App(){
 const [b,set]=useState<Board>(), [busy,lock]=useState(false), [angle,rotate]=useState(0)
 const [name,type]=useState(''),[error,warn]=useState(''),[view,show]=useState(false)
 const [time,tick]=useState(Date.now()),[copy,copied]=useState(false)
 const active=useRef(false),seq=useRef(0),offset=useRef(0),ready=useRef(false),pending=useRef(false)
 function update(board:Board){
  offset.current=board.now-Date.now()
  tick(board.now);set(board)
 }
 async function refresh(){
  if(!ready.current)return
  if(active.current){pending.current=true;return}
  const id=++seq.current
  try{
   const data=await request('snapshot')
   if(id===seq.current){update(data);warn('')}
  }catch{if(id===seq.current)warn('Connection lost. Tap to retry.')}
 }
 useEffect(()=>{
  connect(refresh).then(()=>{ready.current=true;refresh()}).catch(e=>warn(e.message||'Check your connection.'))
  window.addEventListener('focus',refresh);window.addEventListener('online',refresh)
  const poll=setInterval(refresh,20000)
  const clock=setInterval(()=>tick(Date.now()+offset.current),1000)
  return ()=>{clearInterval(clock);clearInterval(poll);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh)}
 },[])
 useEffect(()=>{
  const next=Math.min(...(b?.slots.map(s=>s.until||Infinity)||[]))
  if(isFinite(next)){
   const timer=setTimeout(refresh,Math.max(200,next-offset.current-Date.now()+100))
   return ()=>clearTimeout(timer)
  }
 },[b])
 async function act(action:'spin'|'claim'|'handoff'){
  if(!b||active.current)return
  active.current=true;seq.current++;lock(true);warn('')
  try{
   const data=await request(action,action==='spin'?null:b.turn,name.trim()&&action==='claim'?name.trim():undefined)
   if(action==='spin'&&data.color){
    const target=-colors.indexOf(data.color)*step
    const distance=22*360+((target-angle)%360+360)%360
    rotate(angle+distance)
    if(!reduced()){
     const before=performance.now()
     ratchet(Math.round(distance/step))
     await new Promise(r=>setTimeout(r,spinMs+50))
     data.now+=performance.now()-before
    }
    chime()
   }
   if(action==='claim'&&data.slots.find(s=>s.color===data.color)?.name){
    chime(true)
    if(!reduced())void confetti({particleCount:65,colors:paint,spread:82,origin:{y:.6}})
   }
   if(action==='handoff'){type('');show(false)}
   update(data)
  }catch{warn('Couldn’t confirm your turn. Tap to reconnect.')}
  finally{active.current=false;lock(false);if(pending.current){pending.current=false;refresh()}}
 }
 if(!b)return <main><h1>Rainbow Exchange Gift</h1>{error?<><p>{error}</p><button onClick={()=>location.reload()}>Retry</button></>:<p>Setting up your wheel…</p>}</main>
 const mine=b.slots.find(s=>s.color===b.color),count=b.slots.filter(s=>s.name).length,full=count===7
 const left=Math.max(0,Math.ceil(((mine?.until||0)-time)/1000))
 const free=b.slots.some(s=>!s.name&&!s.until)
 const disabled=busy||!!mine||!free||!!error
 const list=<ul>{b.slots.map((s,i)=><li key={s.color}><i style={{background:paint[i]}}/>{s.color}<strong>{s.name||(s.until?'Held':'Available')}</strong></li>)}</ul>
 const wheel=<Wheel board={b} angle={angle} disabled={disabled} spin={()=>act('spin')}/>
 async function share(){
  const text='Rainbow Exchange Gift ♡\n'+b!.slots.map(s=>s.color+' · '+s.name).join('\n')
  try{if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);copied(true)}}
  catch(e){if((e as Error).name!=='AbortError')window.prompt('Copy the results',text)}
 }
 return <main>
 <header>✦  Rainbow Exchange Gift  ✦</header>
 <div role="status">{error&&<button className="link" onClick={refresh}>{error}</button>}</div>
 {full?<><h1>All seven colors are in!</h1>{list}<button onClick={share}><Share2/>{copy?'Copied!':'Share results'}</button><div className="mini">{wheel}</div></>
 :mine&&(!view||!mine.name)?<section key={mine.color}>
 <div className="swatch" style={{background:paint[colors.indexOf(mine.color)]}}>{mine.name?<Check size={60}/>: '✦'}</div>
 <h1 aria-live="polite">{mine.name?mine.color+' is yours, '+mine.name+'!':'You got '+mine.color+'!'}</h1>
 {mine.name?<><button onClick={()=>show(true)}>View wheel</button>
 <button className="link" disabled={busy||!!error} onClick={()=>confirm('Ready for the next friend? Your color will stay saved.')&&act('handoff')}><UsersRound/> Pass the phone</button></>
 :<form onSubmit={e=>{e.preventDefault();if(name.trim()&&left&&!busy&&!error)act('claim')}}>
 <p>Held for you · {Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</p>
 <label>Your name<input value={name} maxLength={24} autoComplete="off" required onChange={e=>type(e.target.value.replace(/[\x00-\x1f\x7f]/g,''))}/></label>
 <button disabled={!name.trim()||busy||!left||!!error}>{busy?'Saving…':'Lock in '+mine.color}</button></form>}
 </section>:<>
 <h1>Find your color</h1>
 <p>{mine?'Your color is '+mine.color:name?'Your hold expired. Spin again.':'Spin nyo yung wheel, mga bonak'}</p>
 {wheel}
 <div className="count">{count} of 7 claimed</div>
 {mine?<button onClick={()=>show(false)}>Back to your color</button>:<button disabled={disabled} onClick={()=>act('spin')}><RotateCw/>{busy?'Spinning…':free?'Spin the wheel':'Waiting for a friend'}</button>}
 <details><summary>View colors <ChevronDown size={16}/></summary>{list}</details>
 </>}
 {demo&&<footer>Single-phone demo · <button onClick={()=>confirm('Clear all demo turns?')&&reset()}>Reset</button></footer>}
 </main>
}
document.documentElement.style.setProperty('--spin',spinMs+'ms '+easing)
createRoot(document.getElementById('root')!).render(<Music><App/></Music>)
