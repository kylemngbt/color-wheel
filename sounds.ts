export const spinMs = 35550
const reverseAt = 19650

// Measure travel in slices so the first two bursts keep the same speed
// regardless of the final color. Ease the drift to zero at each reversal.
function progress(ms:number, slices:number) {
  const burst = (from:number) => {
    const u = Math.max(0,Math.min(1,(ms-from)/6750))
    return 1-(1-u)**3*(1+3*u)
  }
  if (ms <= reverseAt) {
    const first = Math.min(1,ms/8100)
    const coast = Math.max(0,(ms-17250)/2400)
    const drift = 2*(ms-1200*coast**2)/(reverseAt-1200)
    return (58*(1-(1-first)**3) + 49*burst(10500) + drift)/slices
  }
  const u = (ms-reverseAt)/(spinMs-reverseAt)
  const drift = u*u*(3-2*u)
  return (109 - 49*burst(reverseAt) - drift - (59-slices)*burst(28800))/slices
}

const samples = spinMs/25
export function motion(slices:number) {
  const positions = Array.from({length:samples+1}, (_,i)=>progress(i*25,slices))
  document.documentElement.style.setProperty('--spin',spinMs+'ms linear('+positions.join(',')+')')
  return positions
}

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

export function ratchet(slices:number, positions:number[]) {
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
