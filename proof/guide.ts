/**
 * PANT-2038 test bed: the guide alone, still, facing the viewer, on a see-through page, drawn as
 * sharp as the screen allows, from the same painted sprite sheet the game draws it from. scripts/guide-check.mjs renders its reference crops from this page
 * and compares the app's guide (?guide=still) with them (playtest check C4).
 *
 *   ?scale=0.63   how big the guide is (default: its size on the home map)
 *   &dpr=2        canvas pixels per page pixel (default: the screen's). 1 draws like the app does today.
 *   &skin=bramble another cast member on the same rig
 *
 * Marks data-guide-box and data-guide-eyes on #stage (page px), like the app marks them on #game.
 * Dev only: `npm run dev`, then /proof/guide.html. Not part of the app build.
 */
import Phaser from 'phaser'
import { LANTERN_ASSET_ROOT, LANTERN_ASSETS } from '../src/core/lantern/assets'
import { HOME_GUIDE_SCALE } from '../src/core/lantern/homeMap'
import { CAST_SKINS, DEFAULT_SKIN, roundCreature } from '../src/lantern/rig'
import { PuppetView } from '../src/puppet/phaser/PuppetView'
import { Puppet } from '../src/puppet/puppet'
import { parseRig } from '../src/puppet/schema'

const W = 1180
const H = 820
const params = new URLSearchParams(window.location.search)
const scale = Number(params.get('scale') ?? HOME_GUIDE_SCALE)
const dpr = Math.max(1, Math.min(4, Number(params.get('dpr') ?? window.devicePixelRatio ?? 1)))
const skin = (CAST_SKINS as readonly string[]).includes(params.get('skin') ?? '') ? params.get('skin')! : DEFAULT_SKIN

class GuideBed extends Phaser.Scene {
  constructor() {
    super('guide-bed')
  }

  preload(): void {
    // The page sits in proof/, the art at the site root.
    this.load.setPath(`../${LANTERN_ASSET_ROOT}`)
    // The game draws a cast member as one painted sprite, cut from a sheet of poses (PuppetView.redraw), so
    // the sheets are loaded here the way the game loads them: with their cells. Loaded as plain pictures,
    // as this page once did, the whole sheet of eight poses is drawn where the guide stands (backlog t-088).
    for (const a of LANTERN_ASSETS) {
      if (!(a.key.startsWith('face3d.') || a.key.startsWith(`${skin}.`) || a.key.startsWith('lantern.plush.'))) continue
      if (a.frame) this.load.spritesheet(a.key, a.file, a.frame)
      else this.load.image(a.key, a.file)
    }
  }

  create(): void {
    // The canvas is dpr times the page in each direction; the camera zooms so the scene keeps page px.
    const cam = this.cameras.main
    cam.setZoom(dpr)
    cam.centerOn(W / 2, H / 2)
    const bounds = { minX: 0, maxX: W, minY: 0, maxY: H, scaleRange: [scale, scale] as const }
    const guide = new PuppetView(this, W / 2, H * 0.7, new Puppet(parseRig(roundCreature), skin, { seed: 11 }), { interactive: false, bounds })
    guide.freeze(0)
    const box = (r: Phaser.Geom.Rectangle | null): string => (r ? [r.x, r.y, r.width, r.height].map((v) => v.toFixed(1)).join(',') : '')
    const stage = document.getElementById('stage')!
    stage.dataset.guideBox = box(guide.partBounds())
    stage.dataset.guideEyes = box(guide.partBounds(['eyeL', 'eyeR']))
    stage.dataset.renderer = this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'
    stage.dataset.dpr = String(dpr)
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  width: W * dpr,
  height: H * dpr,
  transparent: true,
  // The same drawing settings as the app (src/main.ts).
  render: { antialias: true },
  scale: { mode: Phaser.Scale.NONE },
  audio: { noAudio: true },
  scene: GuideBed,
})
