export const gifts = [
  { giftId: 'starlight' as const, x: -1.32, z: 0.72, w: 0.76, h: 0.58, d: 0.68, angle: -0.34, paper: '#866477', ribbon: '#e3b975' },
  { giftId: 'time' as const, x: 1.13, z: 0.64, w: 0.87, h: 0.47, d: 0.65, angle: 0.38, paper: '#9b4b56', ribbon: '#efce9c' },
  { giftId: 'journey' as const, x: 1.9, z: 0.62, w: 0.58, h: 0.36, d: 0.49, angle: -0.16, paper: '#587b8a', ribbon: '#ded1ac' },
  { giftId: 'warmth' as const, x: -0.46, z: 1.32, w: 0.65, h: 0.33, d: 0.61, angle: 0.3, paper: '#557d75', ribbon: '#d9b47b' },
  { giftId: 'dreams' as const, x: 0.34, z: 1.45, w: 0.55, h: 0.34, d: 0.48, angle: -0.27, paper: '#bd9b75', ribbon: '#823f4b' },
  { giftId: 'memories' as const, x: -1.83, z: -0.27, w: 0.56, h: 0.41, d: 0.54, angle: 0.23, paper: '#345273', ribbon: '#a4bcd2' },
  { giftId: 'courage' as const, x: 0.98, z: -0.79, w: 0.72, h: 0.64, d: 0.62, angle: 0.43, paper: '#526e6b', ribbon: '#c6a377' },
  { giftId: 'wonder' as const, x: -0.68, z: -0.93, w: 0.64, h: 0.47, d: 0.59, angle: 0.34, paper: '#ac8877', ribbon: '#e6bc7a' },
]

export type GiftId = typeof gifts[number]['giftId']
