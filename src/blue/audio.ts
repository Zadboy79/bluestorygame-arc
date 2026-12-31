// WebAudio music and sound effects. No assets and no samples: everything is synthesized, so it is royalty free.
// The AudioContext is created on the first call that follows a user gesture, so nothing plays when the site opens.
//
// Two sound worlds:
//  - game (Blue Street, Sunny Block, Violet Lane): tense, low and quiet, with zombie groans, footsteps and warning sirens
//  - hub (Blue Night Hub): upbeat disco with a kick, crowd chatter and food stall sizzle, louder than the game

interface Track {
  bpm: number
  root: number
  swing: number
  chords: number[][]
  arp: OscillatorType
  lead: OscillatorType
  hat: number
  /** Four-on-the-floor kick (the Hub). */
  kick?: boolean
  /** Dark, sparse game music: a low drone, a heartbeat and a few distant notes. */
  tense?: boolean
}

const TRACKS: Track[] = [
  // Blue Street: low, slow and watchful
  { bpm: 92, root: 52, swing: 0, chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], arp: 'sine', lead: 'triangle', hat: 0.012, tense: true },
  // Sunny Block: a little quicker, dry and uneasy
  { bpm: 100, root: 55, swing: 0.06, chords: [[0, 3, 6], [-1, 3, 6], [-3, 0, 4], [-4, -1, 3]], arp: 'sine', lead: 'sine', hat: 0.012, tense: true },
  // Violet Lane: the slowest and darkest
  { bpm: 84, root: 49, swing: 0.03, chords: [[0, 3, 6], [-3, 0, 3], [1, 4, 7], [-6, -3, 0]], arp: 'sine', lead: 'sine', hat: 0.008, tense: true },
  // Blue Night Hub: neon disco groove
  { bpm: 122, root: 57, swing: 0.1, chords: [[0, 3, 7], [5, 8, 12], [-2, 2, 5], [7, 10, 14]], arp: 'triangle', lead: 'square', hat: 0.04, kick: true },
]

export const HUB_TRACK = 3

/** DJ Mode raises the tempo by this much. */
const DJ_TEMPO = 1.22

const readVolume = (key: string, fallback: number) => {
  const v = Number(localStorage.getItem(key))
  return localStorage.getItem(key) !== null && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let musicGain: GainNode | null = null
let sfxBus: GainNode | null = null
let ambGain: GainNode | null = null
let noiseBuf: AudioBuffer | null = null
let muted = localStorage.getItem('bluestory:muted') === '1'
let volHub = readVolume('bluestory:volHub', 1)
let volGame = readVolume('bluestory:volGame', 0.7)
let dj = false
let zone = 0
let step = 0
let nextTime = 0
let timer: number | undefined
let ambTimer: number | undefined

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
const inHub = () => zone === HUB_TRACK

/** The music, effects and ambience levels for whichever world is playing right now. */
function levels() {
  const hub = inHub()
  return {
    music: hub ? 0.34 * volHub * (dj ? 1.7 : 1) : 0.15 * volGame,
    sfx: hub ? volHub : volGame,
    amb: hub ? 0.9 * volHub * (dj ? 0.55 : 1) : 0,
  }
}

function applyLevels(ramp = 0.08) {
  if (!ctx || !musicGain || !sfxBus || !ambGain) return
  const l = levels()
  const t = ctx.currentTime
  musicGain.gain.setTargetAtTime(l.music, t, ramp)
  sfxBus.gain.setTargetAtTime(l.sfx, t, ramp)
  ambGain.gain.setTargetAtTime(l.amb, t, ramp)
}

function ensure(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.9
    master.connect(ctx.destination)
    musicGain = ctx.createGain()
    musicGain.connect(master)
    sfxBus = ctx.createGain()
    sfxBus.connect(master)
    ambGain = ctx.createGain()
    ambGain.connect(master)
    const l = levels()
    musicGain.gain.value = l.music
    sfxBus.gain.value = l.sfx
    ambGain.gain.value = l.amb
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, endFreq?: number, dest?: AudioNode) {
  const c = ensure()
  if (!c || !master) return
  const t0 = when || c.currentTime
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(dest ?? sfxBus ?? master)
  osc.start(t0)
  osc.stop(t0 + dur + 0.03)
}

function noise(dur: number, gain: number, when = 0, dest?: AudioNode) {
  const c = ensure()
  if (!c || !master || !noiseBuf) return
  const t0 = when || c.currentTime
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  const g = c.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(g).connect(dest ?? sfxBus ?? master)
  src.start(t0)
  src.stop(t0 + dur + 0.02)
}

/** A short burst of filtered noise: crowd murmur, sizzle, or a rumble. */
function filtered(dur: number, gain: number, kind: BiquadFilterType, freq: number, q: number, dest: AudioNode, when = 0) {
  const c = ensure()
  if (!c || !noiseBuf) return
  const t0 = when || c.currentTime
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const f = c.createBiquadFilter()
  f.type = kind
  f.frequency.value = freq
  f.Q.value = q
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.08, dur / 3))
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(f).connect(g).connect(dest)
  src.start(t0)
  src.stop(t0 + dur + 0.05)
}

function playStep(tr: Track, s: number, when: number, stepDur: number) {
  if (!musicGain) return
  const chord = tr.chords[Math.floor(s / 16) % tr.chords.length]
  const pos = s % 16
  const base = tr.root
  if (tr.tense) {
    // dark game music: a drone under each chord, a slow heartbeat, a few distant notes
    if (pos === 0) tone(hz(base + chord[0] - 12), stepDur * 15, 'triangle', 0.26, when, undefined, musicGain)
    if (pos === 0) tone(62, 0.18, 'sine', 0.55, when, 36, musicGain)
    if (pos === 3) tone(62, 0.14, 'sine', 0.3, when, 36, musicGain)
    if (pos === 8 && Math.floor(s / 16) % 2 === 1) tone(58, 0.16, 'sine', 0.35, when, 34, musicGain)
    if (pos % 4 === 2) tone(hz(base + chord[(pos / 4) % 3 | 0] + 12), 0.5, tr.arp, 0.1, when, undefined, musicGain)
    if (pos === 10 && Math.floor(s / 16) % 2 === 0) tone(hz(base + chord[1] + 24), 1, tr.lead, 0.06, when, undefined, musicGain)
    if (pos % 8 === 4) noise(0.14, tr.hat, when, musicGain)
    return
  }
  if (pos === 0 || pos === 8 || (tr.swing > 0.1 && pos === 6)) tone(hz(base + chord[0] - 12), 0.28, 'sine', 0.55, when, undefined, musicGain)
  if (pos % 2 === 0) tone(hz(base + chord[(pos / 2) % 3] + 12), 0.2, tr.arp, 0.28, when, undefined, musicGain)
  if ([0, 3, 6, 10, 12].includes(pos)) tone(hz(base + chord[(pos + Math.floor(s / 16)) % 3] + 24), 0.16, tr.lead, 0.16, when, undefined, musicGain)
  if (pos % 4 === 2) noise(0.04, tr.hat, when, musicGain)
  if (tr.kick && pos % 4 === 0) tone(110, 0.14, 'sine', 0.6, when, 45, musicGain)
  if (tr.kick && dj) {
    // DJ Mode: stronger bass, claps and busy hats
    if (pos % 4 === 0) tone(55, stepDur * 3.2, 'sine', 0.7, when, undefined, musicGain)
    if (pos === 4 || pos === 12) noise(0.1, 0.16, when, musicGain)
    if (pos % 2 === 1) noise(0.03, 0.05, when, musicGain)
  }
}

/** The last few scheduled music steps, so the Hub mini-games can follow the beat that is playing right now. */
const recentSteps: { index: number; time: number; dur: number }[] = []

function schedule() {
  const c = ctx
  if (!c) return
  const tr = TRACKS[zone]
  const stepDur = 60 / (tr.bpm * (inHub() && dj ? DJ_TEMPO : 1)) / 4
  while (nextTime < c.currentTime + 0.18) {
    const swingOffset = step % 2 === 1 ? stepDur * tr.swing : 0
    playStep(tr, step, nextTime + swingOffset, stepDur)
    recentSteps.push({ index: step, time: nextTime, dur: stepDur })
    if (recentSteps.length > 24) recentSteps.shift()
    nextTime += stepDur
    step += 1
  }
}

/** The Hub's background life: crowd chatter, food stall sizzle and the odd clink or cheer. */
function ambience() {
  if (!ctx || !ambGain || !inHub()) return
  const out = ambGain
  const t = ctx.currentTime
  for (let i = 0; i < 2; i++) filtered(0.18 + Math.random() * 0.3, 0.05 + Math.random() * 0.05, 'bandpass', 500 + Math.random() * 1300, 4, out, t + Math.random() * 0.4)
  if (Math.random() < 0.3) filtered(1.1, 0.035, 'highpass', 5200, 0.7, out, t)
  if (Math.random() < 0.25) tone(2400 + Math.random() * 1400, 0.06, 'sine', 0.05, t + Math.random() * 0.3, undefined, out)
  if (Math.random() < 0.08) filtered(1.4, 0.08, 'bandpass', 1100, 1.2, out, t)
}

function startAmbience() {
  if (ambTimer === undefined) ambTimer = window.setInterval(ambience, 650)
}
function stopAmbience() {
  if (ambTimer !== undefined) window.clearInterval(ambTimer)
  ambTimer = undefined
}

export const audio = {
  isMuted: () => muted,
  setMuted(value: boolean) {
    muted = value
    localStorage.setItem('bluestory:muted', value ? '1' : '0')
    if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.9, ctx.currentTime, 0.05)
  },
  /** Music volume of each sound world, 0 to 1. */
  getVolumes: () => ({ hub: volHub, game: volGame }),
  setVolume(world: 'hub' | 'game', value: number) {
    const v = Math.max(0, Math.min(1, value))
    if (world === 'hub') volHub = v
    else volGame = v
    localStorage.setItem(world === 'hub' ? 'bluestory:volHub' : 'bluestory:volGame', String(v))
    applyLevels()
  },
  startMusic(z: number) {
    const c = ensure()
    if (!c) return
    zone = z
    step = 0
    recentSteps.length = 0
    nextTime = c.currentTime + 0.1
    applyLevels(0.05)
    if (timer === undefined) timer = window.setInterval(schedule, 50)
    if (inHub()) startAmbience()
    else stopAmbience()
  },
  stopMusic() {
    if (timer !== undefined) window.clearInterval(timer)
    timer = undefined
    stopAmbience()
    dj = false
    applyLevels(0.05)
  },
  setZone(z: number) {
    if (z === zone) return
    zone = z
    step = 0
    recentSteps.length = 0
    if (ctx && musicGain) {
      musicGain.gain.cancelScheduledValues(ctx.currentTime)
      musicGain.gain.setValueAtTime(0.01, ctx.currentTime)
      applyLevels(0.4)
      nextTime = ctx.currentTime + 0.05
    }
    if (inHub()) startAmbience()
    else stopAmbience()
  },
  /** DJ Mode: louder, stronger bass and a faster beat. It only has an effect in the Hub. */
  setDj(on: boolean) {
    if (dj === on) return
    dj = on
    applyLevels(0.12)
  },
  isDj: () => dj,
  /** Where the music is right now, counted in beats since it started (null when no music is running). */
  beatNow(): number | null {
    if (!ctx || timer === undefined) return null
    const now = ctx.currentTime
    let last: (typeof recentSteps)[number] | null = null
    for (const r of recentSteps) if (r.time <= now) last = r
    if (!last) return null
    return (last.index + Math.min(1, (now - last.time) / last.dur)) / 4
  },
  /** Beats per minute of the track that is playing. */
  bpmNow: () => TRACKS[zone].bpm * (inHub() && dj ? DJ_TEMPO : 1),
}

export const sfx = {
  shoot: () => {
    tone(900, 0.08, 'square', 0.07, 0, 240)
    noise(0.04, 0.05)
  },
  hit: () => {
    noise(0.05, 0.1)
    tone(170, 0.08, 'sine', 0.12, 0, 90)
  },
  defeat: () => {
    tone(520, 0.2, 'triangle', 0.16, 0, 150)
    noise(0.08, 0.08)
  },
  hurt: () => tone(220, 0.28, 'sawtooth', 0.12, 0, 80),
  breach: () => {
    tone(130, 0.3, 'sawtooth', 0.14, 0, 55)
    noise(0.15, 0.1)
  },
  /** A cheerful rising arpeggio (used for the cheer emote in the Hub). */
  wave: () => {
    const c = ensure()
    if (!c) return
    ;[60, 64, 67, 72].forEach((n, i) => tone(hz(n + 12), 0.22, 'triangle', 0.14, c.currentTime + i * 0.1))
  },
  /** A warning siren when a Wave or a Boss arrives. */
  warn: () => {
    const c = ensure()
    if (!c) return
    for (let i = 0; i < 3; i++) {
      tone(430, 0.26, 'sawtooth', 0.06, c.currentTime + i * 0.52, 560)
      tone(560, 0.26, 'sawtooth', 0.06, c.currentTime + i * 0.52 + 0.26, 430)
    }
  },
  /** A low zombie groan: a dull, wobbling saw that sinks in pitch. */
  groan: () => {
    const c = ensure()
    if (!c || !sfxBus) return
    const t0 = c.currentTime
    const osc = c.createOscillator()
    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    const lp = c.createBiquadFilter()
    const g = c.createGain()
    const start = 105 + Math.random() * 35
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(start, t0)
    osc.frequency.exponentialRampToValueAtTime(start * 0.55, t0 + 1.2)
    lfo.frequency.value = 5 + Math.random() * 3
    lfoGain.gain.value = 9
    lfo.connect(lfoGain).connect(osc.frequency)
    lp.type = 'lowpass'
    lp.frequency.value = 420
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.25)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3)
    osc.connect(lp).connect(g).connect(sfxBus)
    osc.start(t0)
    lfo.start(t0)
    osc.stop(t0 + 1.4)
    lfo.stop(t0 + 1.4)
  },
  /** A soft footstep on the street. */
  step: () => {
    noise(0.05, 0.04)
    tone(70 + Math.random() * 14, 0.07, 'sine', 0.07, 0, 42)
  },
  zone: () => {
    tone(200, 0.5, 'sine', 0.14, 0, 900)
    tone(1200, 0.4, 'triangle', 0.08, (ensure()?.currentTime ?? 0) + 0.3)
  },
  coin: () => {
    const c = ensure()
    if (!c) return
    tone(988, 0.1, 'square', 0.1, c.currentTime)
    tone(1319, 0.25, 'square', 0.1, c.currentTime + 0.09)
  },
  gameOver: () => {
    const c = ensure()
    if (!c) return
    ;[67, 64, 60, 55].forEach((n, i) => tone(hz(n), 0.3, 'triangle', 0.14, c.currentTime + i * 0.18))
  },
}
