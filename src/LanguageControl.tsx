import { languages } from './i18n'
import type { Locale } from './i18n'

export function LanguageControl({ locale, label, select }: { locale: Locale; label: string; select: (locale: Locale) => void }) {
  return (
    <div className="language-control" role="group" aria-label={label}>
      {languages.map(({ locale: language, label, name }) => (
        <button key={language} type="button" lang={language} aria-label={name} aria-pressed={locale === language}
          onClick={() => select(language)}>{label}</button>
      ))}
    </div>
  )
}
