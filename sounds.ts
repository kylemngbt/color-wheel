export const spinMs = 26400

// Overshoot the destination clockwise, then unwind to exactly one
// net journey. The last burst starts and ends at zero velocity.
const reverseAt = 19650
function progress(t:number) {
  const ms = t * spinMs
  if (ms >= reverseAt) {
    const u = (ms-reverseAt)/(spinMs-reverseAt)
    return 1 + .83*(1-u)**3*(1+3*u)
  }
  const first = Math.min(1,ms/8100)
  const second = Math.max(0,Math.min(1,(ms-10500)/6750))
  const coast = Math.max(0,(ms-17250)/2400)
  const drift = .036*(ms-1200*coast**2)/(reverseAt-1200)
  return .973*(1-(1-first)**3) + .821*(1-(1-second)**3*(1+3*second)) + drift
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
  // Count slice boundaries in both directions, including repeat crossings.
  for (let j=1; j<positions.length; j++) {
    const from=positions[j-1]*slices, to=positions[j]*slices
    const direction=Math.sign(to-from)
    for (let i=Math.round(from); i!==Math.round(to); i+=direction) {
      const boundary=i+direction*.5
      const fraction=(boundary-from)/(to-from)
      const delay=(j-1+fraction)/samples*spinMs/1000
      const pitch=1.08-.22*delay/(spinMs/1000)
      note(920*pitch,440,.049,.093,delay,'triangle')
      note(1770*pitch,1080,.027,.029,delay)
    }
  }
}

export function chime(saved=false) {
  const notes=saved ? [523,659,784,1047] : [784,1047]
  notes.forEach((hz,i)=>note(hz,hz,.48,.066,i*.085))
}
