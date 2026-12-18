const immersiveViewKey = 'wonderland.immersive-view'

export function readImmersiveView(storage?: Pick<Storage, 'getItem'>) {
  try { return (storage ?? window.localStorage).getItem(immersiveViewKey) === 'true' } catch { return false }
}

export function writeImmersiveView(enabled: boolean, storage?: Pick<Storage, 'setItem'>) {
  try { (storage ?? window.localStorage).setItem(immersiveViewKey, String(enabled)) } catch { /* The view can still be toggled for this visit. */ }
}
