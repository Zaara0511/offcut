import { ReactNode } from 'react'
import { Flow, STEPS } from './flow'
import { t } from './i18n'
import { Step } from './route'

/** The dashed line of steps, shared by the scan wizard and the guided flow. */
export function StepList({ items, now, label }: { items: [string, string][]; now: string; label?: string }) {
  const at = items.findIndex(s => s[0] === now)
  return (
    <ol className="steps" aria-label={label}>
      {items.map(([s, name], i) => (
        <li key={s} className={i < at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>
          {name}
        </li>
      ))}
    </ol>
  )
}
export const FlowSteps = ({ flow, step }: { flow: Flow; step: Step }) => (
  <nav className="stepbar">
    <StepList items={STEPS[flow].map(s => [s, t(`step.${s}`)])} now={step} label={t('step.label')} />
  </nav>
)
/** Every step ends with the same bar: Back, then one main button. */
export const Bar = ({ onBack, backOff, children }: { onBack: () => void; backOff?: boolean; children: ReactNode }) => (
  <footer className="bar">
    <button className="alt" disabled={backOff} onClick={onBack}>
      {t('back')}
    </button>
    {children}
  </footer>
)
