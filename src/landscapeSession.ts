const key = 'wonderland.landscape.v1'

export function needsLandscapeGuide(portraitTouch: boolean, storage?: Pick<Storage, 'getItem'>) {
  if (!portraitTouch) return false
  try {
    return (storage ?? globalThis.sessionStorage).getItem(key) !== 'dismissed'
  } catch {
    return true
  }
}

export function rememberLandscapeGuide(storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? globalThis.sessionStorage).setItem(key, 'dismissed')
  } catch {
    // The mounted app also remembers dismissal, independently of storage.
  }
}
