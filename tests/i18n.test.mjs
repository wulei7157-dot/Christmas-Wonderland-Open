import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectLocale, readLocale, writeLocale, languageKey, translations } from '../src/i18n.ts'
import { gifts } from '../src/scene/giftLayout.ts'

test('first visits respect Chinese script or region and fall back to English', () => {
  for (const language of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'yue-HK']) {
    assert.equal(detectLocale(['fr-FR', language]), 'zh-HK')
  }
  for (const language of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans-HK', 'yue-Hans']) {
    assert.equal(detectLocale([language]), 'zh-CN')
  }
  assert.equal(detectLocale(['en-GB', 'zh-TW']), 'en')
  assert.equal(detectLocale(['es-ES']), 'en')
})

test('a valid explicit choice takes precedence and blocked storage still permits a locale', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }
  writeLocale('zh-HK', storage)
  assert.equal(readLocale(storage, ['en-US']), 'zh-HK')
  data.set(languageKey, 'zh-TW')
  assert.equal(readLocale(storage, ['en-US']), 'zh-HK')
  data.set(languageKey, 'invalid')
  assert.equal(readLocale(storage, ['zh-CN']), 'zh-CN')
  const blocked = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  assert.equal(readLocale(blocked, ['zh-TW']), 'zh-HK')
  assert.doesNotThrow(() => writeLocale('en', blocked))
})

test('arrival and all localized greetings have distinct copy', () => {
  for (const [locale, { blessing }] of Object.entries(translations)) {
    assert.equal(new Set([blessing.arrival, ...blessing.greetings]).size, locale === 'zh-HK' ? 7 : 4)
  }
})

test('the eight scene gifts have stable IDs and distinct themes and poems in each locale', () => {
  const ids = ['starlight', 'time', 'journey', 'warmth', 'dreams', 'memories', 'courage', 'wonder']
  assert.deepEqual(gifts.map((gift) => gift.giftId), ids)
  for (const { blessing } of Object.values(translations)) {
    const poems = ids.map((id) => blessing.gifts[id])
    assert.equal(new Set(poems.map((poem) => poem.title)).size, 8)
    assert.equal(new Set(poems.map((poem) => poem.message)).size, 8)
  }
})
