import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LANGUAGE_KEY, read, write } from '../storage'
import { en, type Messages } from './en'
import { he } from './he'

const languages = { en, he }
type Language = keyof typeof languages

const I18nContext = createContext<{ t: Messages; language: Language; toggleLanguage: () => void } | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => (read(LANGUAGE_KEY) === 'he' ? 'he' : 'en'))
  const t = languages[language]

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = t.dir
    write(LANGUAGE_KEY, language)
  }, [language, t.dir])

  const value = useMemo(
    () => ({ t, language, toggleLanguage: () => setLanguage((current) => (current === 'en' ? 'he' : 'en')) }),
    [t, language],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n needs I18nProvider')
  return value
}

export function useErrorText() {
  const { t } = useI18n()
  return (code: string | null) => (code ? (t.errors[code] ?? t.errors.unexpected) : null)
}
