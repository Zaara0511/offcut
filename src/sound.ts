// Small workshop sounds, made on the spot rather than loaded. Off until someone turns them on.
import { useSyncExternalStore } from 'react'
const KEY = 'offcut-sound'
let on = (() => {
    try {
      return localStorage.getItem(KEY) === 'on'
    } catch {
      return false
    }
  })(),
  ctx: AudioContext | null = null,
  hiss: AudioBuffer | null = null
const heard = new Set<() => void>()
const audio = () => {
  if (!ctx) {
    ctx = new AudioContext()
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
/** A puff of filtered noise: cloth, paper, chalk and blades. */
function puff(at: number, length: number, pitch: number, loud: number, sharp = 1.2, to = pitch) {
  const c = audio(),
    t = c.currentTime + at,
    s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain()
  s.buffer = hiss
  f.type = 'bandpass'
  f.Q.value = sharp
  f.frequency.setValueAtTime(pitch, t)
  f.frequency.exponentialRampToValueAtTime(to, t + length)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(loud, t + Math.min(0.012, length / 4))
  g.gain.exponentialRampToValueAtTime(0.0008, t + length)
  s.connect(f).connect(g).connect(c.destination)
  s.start(t, Math.random() * 0.5, length + 0.02)
}
/** A short tone: pins, wood and small successes. */
function tap(at: number, pitch: number, length: number, loud: number, type: OscillatorType = 'sine', to = pitch) {
  const c = audio(),
    t = c.currentTime + at,
    o = c.createOscillator(),
    g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(pitch, t)
  o.frequency.exponentialRampToValueAtTime(to, t + length)
  g.gain.setValueAtTime(loud, t)
  g.gain.exponentialRampToValueAtTime(0.0008, t + length)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + length + 0.02)
}
const SOUNDS = {
  pin: () => {
    tap(0, 2300, 0.07, 0.05)
    tap(0.004, 320, 0.06, 0.1, 'triangle', 180)
  },
  wrong: () => tap(0, 170, 0.16, 0.14, 'triangle', 95),
  snip: () => {
    puff(0, 0.05, 4200, 0.16, 2.5, 6500)
    puff(0.055, 0.035, 7200, 0.12, 3)
  },
  lift: () => puff(0, 0.16, 900, 0.12, 0.8, 2600),
  chalk: () => {
    for (let i = 0; i < 7; i++) puff(i * 0.16, 0.13, 2600 + Math.random() * 900, 0.06, 1.6)
  },
  paper: () => {
    puff(0, 0.12, 3000, 0.08, 0.7, 1800)
    puff(0.07, 0.1, 4400, 0.05, 0.9)
  },
  tape: () => {
    for (let i = 0; i < 16; i++) puff(i * 0.05, 0.025, 2500 + i * 130, 0.07, 4)
  },
  better: () => {
    tap(0, 660, 0.12, 0.05, 'triangle')
    tap(0.07, 880, 0.16, 0.05, 'triangle')
  },
}
export function play(name: keyof typeof SOUNDS) {
  if (!on) return
  try {
    SOUNDS[name]()
  } catch {
    /* no sound on this device */
  }
}
export function setSound(v: boolean) {
  on = v
  try {
    localStorage.setItem(KEY, v ? 'on' : 'off')
  } catch {
    /* not remembered */
  }
  heard.forEach(f => f())
  if (v) play('pin')
}
export const useSound = () =>
  useSyncExternalStore(
    f => {
      heard.add(f)
      return () => heard.delete(f)
    },
    () => on,
  )
