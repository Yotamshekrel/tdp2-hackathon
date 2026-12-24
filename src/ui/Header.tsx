import { useI18n } from '../i18n/I18n'
import { Logo } from './Logo'

export function Header({ who, onLogout }: { who?: string; onLogout?: () => void }) {
  const { t, language, toggleLanguage } = useI18n()
  return (
    <header className="header">
      <Logo />
      {who && <span className="header-who">{who}</span>}
      <button type="button" className="link" lang={language === 'en' ? 'he' : 'en'} onClick={toggleLanguage}>
        {t.switchLanguage}
      </button>
      {onLogout && <button type="button" className="link" onClick={onLogout}>{t.common.logout}</button>}
    </header>
  )
}
