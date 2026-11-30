// Why the explorer's photo camera (C) could strand you (unity-explorer, read 2026-11-30): pressing C while the scene
// holds the camera saves "scene camera" as the mode to go back to; if the scene hands the camera back while C is still
// open, nothing is restored (the mode is C's), and closing C then returns you to a scene camera that no longer exists:
// a dead view, and C again just loops (ToggleInWorldCameraActivitySystem prevCameraMode, MainCameraSystem
// UpdateGlobalWorldCameraMode). The scene can't see that state (it reports as third person), so it has to be
// prevented: while you stand in a scene's CameraModeArea C is disabled, and entering one closes an open C cleanly
// (CameraModeAreaHandlerSystem). But an area is only registered while the scene isn't holding the camera, so the
// area goes on first and the camera is taken CAM_LOCK_LEAD_MS later; both go when the camera is handed back.
export const CAM_LOCK_LEAD_MS = 400

export type CamLock = { lockSince: number } // 0: no lock
/** One step: whether the area should be on, and whether the scene's camera may be live yet. */
export function camLockStep(s: CamLock, want: boolean, now: number): { state: CamLock; area: boolean; camera: boolean } {
  if (!want) return { state: { lockSince: 0 }, area: false, camera: false }
  const lockSince = s.lockSince || now
  return { state: { lockSince }, area: true, camera: now - lockSince >= CAM_LOCK_LEAD_MS }
}
