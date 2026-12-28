import { useEffect, useState } from 'react'
import { Speaker } from './art'
import { t } from './i18n'
import { Lang, setSettings, useSettings } from './settings'

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
const find = (lang: Lang) => {
  const all = synth?.getVoices() ?? [],
    mine = all.filter(v => v.lang.toLowerCase().replace('_', '-').split('-')[0] === lang)
  // An Indian voice first, then one that works without the internet.
  return mine.find(v => /[-_]IN$/i.test(v.lang)) ?? mine.find(v => v.localService) ?? mine[0]
}
/** Reads the step aloud. Hidden when this device has no voice for the chosen language. */
export function Listen({ text }: { text: string }) {
  const { lang } = useSettings(),
    [, setLoaded] = useState(0),
    voice = find(lang),
    [on, setOn] = useState(false)
  useEffect(() => {
    // Many browsers load their voices a moment after the page.
    const f = () => setLoaded(n => n + 1)
    synth?.addEventListener?.('voiceschanged', f)
    return () => synth?.removeEventListener?.('voiceschanged', f)
  }, [])
  // Stops when the step or the language changes.
  useEffect(
    () => () => {
      synth?.cancel()
      setOn(false)
    },
    [text, lang],
  )
  if (!synth || !voice) return null
  return (
    <button
      className="listen"
      aria-pressed={on}
      onClick={() => {
        synth.cancel()
        if (on) return setOn(false)
        const u = new SpeechSynthesisUtterance(text)
        u.voice = voice
        u.lang = voice.lang
        u.rate = 0.92
        u.onend = u.onerror = () => setOn(false)
        setOn(true)
        synth.speak(u)
      }}
    >
      <Speaker on={!on} /> <span>{t(on ? 'listen.stop' : 'listen')}</span>
    </button>
  )
}
export function LangSwitch() {
  const { lang } = useSettings()
  return (
    <div className="langs" role="group" aria-label={t('lang')}>
      <button lang="en" aria-pressed={lang === 'en'} onClick={() => setSettings({ lang: 'en' })}>
        English
      </button>
      <button lang="hi" aria-pressed={lang === 'hi'} onClick={() => setSettings({ lang: 'hi' })}>
        हिन्दी
      </button>
    </div>
  )
}
export function UnitSwitch() {
  const { unit } = useSettings()
  return (
    <div className="langs" role="group" aria-label={t('unit')}>
      <button aria-pressed={unit === 'in'} onClick={() => setSettings({ unit: 'in' })}>
        {t('unit.in')}
      </button>
      <button aria-pressed={unit === 'cm'} onClick={() => setSettings({ unit: 'cm' })}>
        {t('unit.cm')}
      </button>
    </div>
  )
}
