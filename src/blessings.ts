import type { GiftId } from './scene/giftLayout'

export interface GiftBlessing {
  giftId: GiftId
  dismiss: () => void
}

export type GuardianMessage = 'arrival' | 'greeting'
export type SceneBlessing = (GiftBlessing & { kind: 'gift' }) | { kind: 'guardian'; greeting?: number } | { kind: 'secretGift'; dismiss: () => void }
