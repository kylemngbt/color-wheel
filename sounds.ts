export const spinMs = 17250

// Coast almost to a stop, creep for a beat, then surge and settle.
// Keep a small forward velocity across both joins.
function progress(t:number) {
  const ms = t * spinMs
  const drift = .018*t
  if (ms <= 8100) return drift + .53*(1-(1-ms/8100)**3)
  if (ms <= 10500) return drift + .53
  const u = (ms-10500)/6750
  return .53 + drift + .452*(1-(1-u)**3*(1+3*u)) + .018*(1-t)*u*u
}

// Sample the same motion for the disc, counter-rotating labels and sound.
const positions = Array.from({length:691}, (_,i)=>progress(i/690))
export const easing = 'linear('+positions.join(',')+')'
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

export function ratchet(slices:number) {
  if (!enabled || !audio) return
  let j=1
  for (let i=0; i<slices; i++) {
    const boundary=(i+.5)/slices
    while (positions[j]<boundary) j++
    const fraction=(boundary-positions[j-1])/(positions[j]-positions[j-1])
    const delay=(j-1+fraction)/(positions.length-1)*spinMs/1000
    const pitch=1.08-.22*i/slices
    note(920*pitch,440,.049,.093,delay,'triangle')
    note(1770*pitch,1080,.027,.029,delay)
  }
}

export function chime(saved=false) {
  const notes=saved ? [523,659,784,1047] : [784,1047]
  notes.forEach((hz,i)=>note(hz,hz,.48,.066,i*.085))
}
