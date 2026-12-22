import {useEffect, useRef, useState} from 'react'
import {Volume2, VolumeX} from 'lucide-react'
import {enabled, press, toggleSound} from './sounds'
import {AudioLines} from 'lucide-react'

// Capture the fragment before the invite flow removes it from the address bar.
const params = new URLSearchParams(location.hash.slice(1))
const supplied = params.get('music')
const invite = params.get('invite')
const start = 28

async function loadTrack(hex: string, signal: AbortSignal) {
  if (!/^[a-f0-9]{64}$/i.test(hex)) throw Error('Invalid music link')
  const bytes = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16))
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt'])
  const res = await fetch('/party.bin', {signal})
  if (!res.ok) throw Error('Audio unavailable')
  const data = new Uint8Array(await res.arrayBuffer())
  const mp3 = await crypto.subtle.decrypt({name:'AES-GCM', iv:data.slice(0,12)}, key, data.slice(12))
  return new Blob([mp3], {type:'audio/mpeg'})
}

export function Music({children}: {children: React.ReactNode}) {
  const [entered, enter] = useState(false)
  const [effects, setEffects] = useState(enabled)
  const [slow, allowSkip] = useState(false)
  const started = useRef(false)
  const player = useRef<HTMLAudioElement>(null)
  const [state, setState] = useState<'loading'|'playing'|'paused'|'error'>('loading')
  const [retry, reload] = useState(0)
  const [secret] = useState(() => supplied || (!invite && localStorage.getItem('party-music')))
  useEffect(() => {
    if (invite && !supplied) localStorage.removeItem('party-music')
    if (!secret) return
    const audio = player.current!
    const abort = new AbortController()
    let url = ''
    const timer = window.setTimeout(() => allowSkip(true), 3000)
    const play = () => audio.play().catch(() => {
      if (!abort.signal.aborted && audio.paused) setState(audio.error ? 'error' : 'paused')
    })
    audio.onplaying = () => setState('playing')
    audio.onpause = () => setState('paused')
    audio.onerror = () => setState('error')
    audio.onended = () => { audio.currentTime = start; void play() }
    setState('loading')
    loadTrack(secret, abort.signal).then(blob => {
      if (abort.signal.aborted) return
      localStorage.setItem('party-music', secret)
      url = URL.createObjectURL(blob)
      audio.src = url
      audio.currentTime = start
      if (started.current) void play()
      else setState('paused')
    }).catch(() => { if (!abort.signal.aborted) setState('error') })
    return () => {
      abort.abort()
      clearTimeout(timer)
      audio.onplaying = audio.onpause = audio.onerror = audio.onended = null
      audio.pause()
      if (url) URL.revokeObjectURL(url)
    }
  }, [secret, retry])
  return <div onClickCapture={event => {
    const target = (event.target as Element).closest('button:enabled,summary')
    if (!target || target.classList.contains('effects')) return
    press()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      target.animate?.([{transform:'scale(.96)'},{transform:'scale(1.012)'},{transform:'scale(1)'}], {duration:220,easing:'ease-out'})
  }}>
    {secret && <audio ref={player} preload="auto"/>}
    {!entered && <main className="welcome">
      <header>✦  Rainbow Exchange Gift  ✦</header>
      <div aria-hidden="true" className="seal">✦</div>
      <h1>Spin the wheel?</h1>
      <button disabled={!!secret && state==='loading' && !slow} onClick={() => {
        started.current = true
        if (secret && state==='paused') void player.current!.play().catch(() => setState('paused'))
        enter(true)
      }}>Start</button>
    </main>}
    <div hidden={!entered} className={entered?'arrival':''}>{children}</div>
    <div className="controls">
    {entered && secret &&
    <button className="music" disabled={state==='loading'} onClick={() => {
      const audio = player.current!
      if (state==='error') reload(n => n+1)
      else if (audio.paused) void audio.play().catch(() => setState('error'))
      else audio.pause()
    }}>
      {state==='playing' ? <Volume2/> : <VolumeX/>}
      {{loading:'Loading music…', playing:'Pause music', paused:'Play music', error:'Retry music'}[state]}
    </button>}
    <button className="music effects" aria-pressed={effects} onClick={()=>setEffects(toggleSound())}>
      <AudioLines/>Effects {effects?'on':'off'}
    </button>
    </div>
  </div>
}
