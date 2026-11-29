// Where the briefing video sits on screen, and the panel in the world that fills exactly that (pure; playtest: "make
// sure the video shows up at the right size on retina screens and normal displays too"). The video plays on a panel in
// front of the camera (client/splash.ts: the explorer only plays videos shown in the world); the buttons are 2D UI under
// it. Both come from the canvas's size in the explorer's virtual pixels (UiCanvasInformation: the same on a retina
// screen as on a normal one) and the camera's field of view, which rig.ts sets explicitly (the explorer's default, 60°
// vertical; left unset it kept whatever its own camera had), so the panel lines up with the layout on any screen.
export const CAMERA_FOV = 60
/** Room kept under the video for the buttons (and the note if it fails), in virtual px. */
export const VIDEO_BOTTOM_PX = 130
const MARGIN = 16
const MAX_W = 1280

/** The video's rectangle on the canvas (virtual px): 16:9, as large as fits above the buttons, centred. */
export function videoFrame(cw: number, ch: number): { left: number; top: number; w: number; h: number } {
  const availH = Math.max(90, ch - VIDEO_BOTTOM_PX - 2 * MARGIN)
  const w = Math.min(cw - 2 * MARGIN, MAX_W, (availH * 16) / 9)
  const h = (w * 9) / 16
  return { left: (cw - w) / 2, top: Math.max(MARGIN, (ch - VIDEO_BOTTOM_PX - h) / 2), w, h }
}

/** The panel `dist` m in front of the camera that covers videoFrame: its size (m) and how far above the view's
 *  centre its middle sits (m, along the camera's up). */
export function videoPlane(cw: number, ch: number, dist: number): { w: number; h: number; up: number } {
  const f = videoFrame(cw, ch)
  const visH = 2 * dist * Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180) // the view's height at that distance
  const m = visH / ch // metres per virtual pixel there
  return { w: f.w * m, h: f.h * m, up: (ch / 2 - (f.top + f.h / 2)) * m }
}
