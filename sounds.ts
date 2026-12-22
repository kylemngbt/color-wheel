export const spinMs = 6000
export const easing = 'cubic-bezier(.24,.55,.42,1)'
let audio: AudioContext | undefined
let output: GainNode | undefined
export let enabled = localStorage.getItem('wheel-effects') !== 'off'

export function toggleSound() {
  enabled = !enabled
  if (output && audio) output.gain.setTargetAtTime(enabled ? 1 : 0, audio.currentTime, .006)
  try { localStorage.setItem('wheel-effects', enabled ? 'on' : 'off') } catch {}
  if (enabled) press()
  return enabled
}

// A short attack and an exponential tail keep the taps soft under the song.
function note(hz:number, end:number, length:number, level:number, delay=0, shape:OscillatorType='sine') {
  if (!enabled || !audio || !output) return
  const t = audio.currentTime + delay
  const voice = audio.createOscillator()
  const volume = audio.createGain()
  voice.type = shape
  voice.frequency.setValueAtTime(hz,t)
  voice.frequency.exponentialRampToValueAtTime(end,t+length)
  volume.gain.setValueAtTime(0,t)
  volume.gain.linearRampToValueAtTime(level,t+.003)
  volume.gain.exponentialRampToValueAtTime(.0001,t+length)
  voice.connect(volume).connect(output)
  voice.start(t)
  voice.stop(t+length+.005)
}

export function press() {
  if (!enabled || !window.AudioContext) return
  try {
    if (!audio) {
      audio = new AudioContext()
      output = audio.createGain()
      output.connect(audio.destination)
    }
    if (audio.state !== 'running') void audio.resume().catch(()=>{})
    note(580,285,.095,.09)
    note(880,710,.06,.026,.012)
  } catch { /* Keep the game playable without Web Audio. */ }
}

// Invert the wheel's CSS easing at each boundary to find the click time.
function curve(t:number, a:number, b:number) {
  return 3*(1-t)*(1-t)*t*a + 3*(1-t)*t*t*b + t*t*t
}
export function ratchet(slices:number) {
  if (!enabled || !audio) return
  for (let i=0; i<slices; i++) {
    let lo=0, hi=1
    for (let j=0; j<18; j++) {
      const mid=(lo+hi)/2
      if (curve(mid,.55,1)<(i+.5)/slices) lo=mid
      else hi=mid
    }
    const delay=curve(hi,.24,.42)*spinMs/1000
    const pitch=1.08-.22*i/slices
    note(920*pitch,440,.049,.093,delay,'triangle')
    note(1770*pitch,1080,.027,.029,delay)
  }
}

export function chime(saved=false) {
  const notes=saved ? [523,659,784,1047] : [784,1047]
  notes.forEach((hz,i)=>note(hz,hz,.48,.066,i*.085))
}
