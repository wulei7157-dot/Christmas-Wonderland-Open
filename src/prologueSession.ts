export const prologueKey = 'wonderland.prologue.v1'

export function hasCompletedPrologue(storage?: Pick<Storage, 'getItem'>) {
  try {
    return (storage ?? globalThis.sessionStorage)?.getItem(prologueKey) === 'complete'
  } catch {
    return false
  }
}

export function rememberPrologue(storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? globalThis.sessionStorage)?.setItem(prologueKey, 'complete')
  } catch {
    // The visitor can enter even when session storage is unavailable.
  }
}
