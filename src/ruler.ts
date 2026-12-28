// The marks on the tape measure under the cloth, in the chosen unit.
import { settings } from './settings'
import { INCH, unitWord } from './units'

export type Ruler = { ticks: { at: number; big: boolean }[]; labels: { at: number; text: string }[] }
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500]
/** Marks for a ruler `cm` long. Labels are at least `room` centimetres apart, and each one names its unit. */
export function ruler(cm: number, room: number): Ruler {
  const one = settings().unit === 'in' ? INCH : 1,
    step = STEPS.find(s => s * one >= room) ?? STEPS[STEPS.length - 1],
    parts = step < 5 ? 4 : 5,
    gap = (step * one) / parts
  return {
    ticks: Array.from({ length: Math.floor(cm / gap + 1e-6) + 1 }, (_, i) => ({ at: i * gap, big: i % parts === 0 })),
    labels: Array.from({ length: Math.floor(cm / (step * one) + 1e-6) }, (_, i) => ({
      at: (i + 1) * step * one,
      text: `${(i + 1) * step} ${unitWord()}`,
    })),
  }
}
