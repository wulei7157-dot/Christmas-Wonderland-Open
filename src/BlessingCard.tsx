import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { SceneBlessing } from './blessings'
import type { Copy, Locale } from './i18n'
import { languages, translations } from './i18n'
import { LanguageControl } from './LanguageControl'
import { secretGiftCopy } from './secretGiftCopy'
import signature from './assets/wonderland-signature.svg'

interface Props {
  blessing: SceneBlessing
  copy: Copy
  locale: Locale
  selectLanguage: (locale: Locale) => void
  close: () => void
  scene: RefObject<HTMLElement | null>
}

export default function BlessingCard({ blessing, copy, locale, selectLanguage, close, scene }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const secret = blessing.kind === 'guardian'
  const invitation = blessing.kind === 'secretGift'
  const text = copy.blessing
  const greeting = secret ? blessing.greeting : undefined

  useEffect(() => {
    const card = dialog.current!
    const opener = document.activeElement
    const restoreFocus = opener instanceof HTMLElement && opener !== document.body ? opener : scene.current
    card.showModal()
    closeButton.current!.focus({ preventScroll: true })
    return () => {
      card.close()
      restoreFocus?.focus({ preventScroll: true })
    }
  }, [scene])

  return (
    <dialog
      className={invitation ? 'blessing-card blessing-card--invitation' : secret ? 'blessing-card blessing-card--secret' : 'blessing-card blessing-card--gift'}
      data-gift-id={blessing.kind === 'gift' ? blessing.giftId : undefined}
      ref={dialog}
      aria-labelledby="blessing-title"
      aria-describedby="blessing-message"
      onCancel={(event) => { event.preventDefault(); close() }}
    >
      <button ref={closeButton} className="blessing-card__close" type="button" aria-label={text.close} onClick={close} />
      <div className="blessing-card__ornament" aria-hidden="true">
        <i />
      </div>
      {secret ? <>
        <h2 id="blessing-title"><span>{text.guardianTitle[0]}</span> <span>{text.guardianTitle[1]}</span></h2>
        <p id="blessing-message">{greeting === undefined ? text.arrival : text.greetings[Math.floor(greeting * text.greetings.length)]}</p>
        <p className="blessing-card__signoff">{text.guardianSignoff}</p>
      </> : <>
        <div className="gift-card-languages">
          {languages.map(({ locale: language }) => {
            const active = language === locale
            const titleId = active ? 'blessing-title' : undefined
            const messageId = active ? 'blessing-message' : undefined
            const ninth = secretGiftCopy[language]
            const poem = blessing.kind === 'gift' ? translations[language].blessing.gifts[blessing.giftId] : null
            return <div className="gift-card-copy" key={language} lang={language} inert={!active} aria-hidden={!active || undefined}>
              {poem ? <>
                <h2 id={titleId}><span>{poem.title}</span></h2>
                <p id={messageId} className="gift-card-message">{poem.message}</p>
                <p className="blessing-card__signoff">{translations[language].blessing.giftSignoff}</p>
              </> : <>
                <div className="invitation-content">
                  <div className="invitation-intro">
                    <p className="invitation-eyebrow" lang="en">THE SECRET GIFT</p>
                    <h2 id={titleId}><span>{ninth.title}</span></h2>
                    <p id={messageId} className="gift-card-message">{ninth.surprise}</p>
                    <p className="invitation-message">{ninth.message.map(line => <span key={line}>{line}</span>)}</p>
                  </div>
                </div>
                <div className="invitation-notes">
                  <p className="invitation-whisper">{ninth.whisper}</p>
                </div>
              </>}
            </div>
          })}
        </div>
        <div className="gift-card-footer">
          <img className="gift-card-signature" src={signature} width="1774" height="887" alt="Christmas Wonderland" />
          <LanguageControl locale={locale} label={copy.language} select={selectLanguage} />
        </div>
      </>}
    </dialog>
  )
}
