export interface SoundSettings {
  music: boolean
  wind: boolean
  effects: boolean
  volume: number
  muted: boolean
}

const storageKey = 'wonderland.sound.v1'

export const defaultSoundSettings: SoundSettings = {
  music: false, wind: false, effects: true, volume: 0.8, muted: false,
}

export function readSoundSettings(storage?: Pick<Storage, 'getItem'>): SoundSettings {
  try {
    const saved = JSON.parse((storage ?? window.localStorage).getItem(storageKey) ?? 'null')
    if (saved && typeof saved === 'object') {
      return {
        music: typeof saved.music === 'boolean' ? saved.music : defaultSoundSettings.music,
        wind: typeof saved.wind === 'boolean' ? saved.wind : defaultSoundSettings.wind,
        effects: typeof saved.effects === 'boolean' ? saved.effects : defaultSoundSettings.effects,
        volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaultSoundSettings.volume,
        muted: typeof saved.muted === 'boolean' ? saved.muted : defaultSoundSettings.muted,
      }
    }
  } catch { /* Sound still works when local storage is unavailable. */ }
  return { ...defaultSoundSettings }
}

export function writeSoundSettings(storage: Pick<Storage, 'setItem'> | undefined, settings: SoundSettings) {
  try { (storage ?? window.localStorage).setItem(storageKey, JSON.stringify(settings)) } catch { /* Storage is optional. */ }
}
