export const FOV = 33
export const LOOK_HEIGHT = 2.96
export const MIN_POLAR = 0.20
export const PRESET_SECONDS = 1
export const CAMERA_PRESETS = ['Front', 'Left', 'Back', 'Right', 'Top'] as const
export type CameraPreset = typeof CAMERA_PRESETS[number]

const azimuthOffset: Record<CameraPreset, number> = {
  Front: 0,
  Left: -Math.PI / 2,
  Back: Math.PI,
  Right: Math.PI / 2,
  Top: 0,
}

export function presetAngles(preset: CameraPreset) {
  return { theta: 0.145 + azimuthOffset[preset], phi: preset === 'Top' ? 0.23 : 1.435 }
}

export function shortestAzimuth(start: number, end: number) {
  return start + Math.atan2(Math.sin(end - start), Math.cos(end - start))
}

export function polarLimit(maxDistance: number) {
  // Even at maximum zoom-out, the camera stays above the highest snow drifts.
  const groundClearance = 0.92
  return Math.acos((groundClearance - LOOK_HEIGHT) / maxDistance)
}

export function cameraFraming(width: number, height: number) {
  const aspect = width / Math.max(1, height)
  const stacked = aspect <= 1
  const verticalHalfAngle = Math.tan(FOV * Math.PI / 360)
  const verticalFit = stacked ? 15.9 : 14.15
  const horizontalFit = 2.66 / (verticalHalfAngle * Math.max(0.25, aspect) * (stacked ? 0.89 : 0.73))
  const distance = Math.max(verticalFit, horizontalFit)

  return {
    distance,
    minDistance: distance * (stacked ? 0.8 : 0.75),
    maxDistance: distance * 1.26,
    offsetX: stacked ? 0 : Math.min(0.192, Math.max(0.145, 0.245 - aspect * 0.054)),
    offsetY: stacked ? 0.064 : -0.025,
  }
}
