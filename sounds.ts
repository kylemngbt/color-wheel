export const spinMs = 22000

// Three increasingly long almost-stops before the last burst.
const bursts = [
  {from: 0, to: 4500, distance: .30},
  {from: 6000, to: 9500, distance: .21},
  {from: 11500, to: 14500, distance: .18},
  {from: 17000, to: spinMs, distance: .29},
]

function progress(t:number) {
  const ms = t * spinMs
  // Reserve 2% of the distance for a slow creep that fades at the landing.
  const tail = Math.max(0, (ms-17000)/5000)
  let position = .02*(t + (1-t)*tail*tail)
  for (const {from,to,distance} of bursts) {
    if (ms <= from) break
    const u = Math.min(1, (ms-from)/(to-from))
    position += distance * (1-(1-u)**3*(1+(from===0 ? 0 : 3*u)))
  }
  return position
}

const samples = spinMs/25
const positions = Array.from({length:samples+1}, (_,i)=>progress(i/samples))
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
