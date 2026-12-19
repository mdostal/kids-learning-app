import { createCanvasTexture } from '../canvasTexture';
import { STORY_PROP_FRAME, STORY_PROPS_KEY } from '../../core/lantern/assets';
import type Phaser from 'phaser';

type PropFrame = keyof typeof STORY_PROP_FRAME;

function isPropFrame(key: string): key is PropFrame {
  return Object.prototype.hasOwnProperty.call(STORY_PROP_FRAME, key);
}

/** Where each turnip sits in a basket, in the basket frame's 100-unit square: centre and size. */
const BASKET_TURNIPS = [{ x: 30, y: 48, s: 42 }, { x: 51, y: 43, s: 44 }, { x: 71, y: 48, s: 42 }] as const;

/**
 * A basket of turnips (`basketmmc`: muddy, muddy, clean) from the painted basket and turnips, drawn once
 * into its own texture: the basket, then the turnips in it, then the basket's front again (below its
 * front rim) over the turnips' bottoms, so they sit inside it.
 */
function paintedBasket(scene: Phaser.Scene, key: string): string | undefined {
  const texture = 'lantern.story.painted.' + key;
  if (scene.textures.exists(texture)) return texture;
  const looks = [...key.slice('basket'.length)];
  if (looks.some((l) => l !== 'm' && l !== 'c')) return undefined;
  const canvas = createCanvasTexture(scene, texture, 256, 256);
  if (!canvas) return undefined;
  const c = canvas.context;
  const unit = 2.56;
  const draw = (frame: PropFrame, x: number, y: number, size: number) => {
    const f = scene.textures.getFrame(STORY_PROPS_KEY, STORY_PROP_FRAME[frame]);
    c.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight,
      (x - size / 2) * unit, (y - size / 2) * unit, size * unit, size * unit);
  };
  draw('basket', 50, 50, 100);
  looks.forEach((look, i) => {
    const at = BASKET_TURNIPS[i] ?? BASKET_TURNIPS[1];
    draw(look === 'c' ? 'clean' : 'muddy', at.x, at.y, at.s);
  });
  c.save();
  c.beginPath();
  c.moveTo(0, 48 * unit);
  c.quadraticCurveTo(50 * unit, 78 * unit, 100 * unit, 48 * unit);
  c.lineTo(100 * unit, 100 * unit);
  c.lineTo(0, 100 * unit);
  c.closePath();
  c.clip();
  draw('basket', 50, 50, 100);
  c.restore();
  canvas.refresh();
  return texture;
}

/** Whether `key` has a painting in the loaded story props (a frame, or a basket of painted turnips). */
export function hasPaintedStoryPicture(scene: Phaser.Scene, key: string): boolean {
  return scene.textures.exists(STORY_PROPS_KEY) && (isPropFrame(key) || /^basket[mc]{1,3}$/.test(key));
}

/**
 * A story prop's picture, about `size` px square: its painting from the story props sheet
 * (tools/lantern/story/) when that has loaded, else the drawing below.
 */
export function storyPicture(scene: Phaser.Scene, key: string, size: number): Phaser.GameObjects.Image {
  if (scene.textures.exists(STORY_PROPS_KEY)) {
    if (isPropFrame(key)) return scene.add.image(0, 0, STORY_PROPS_KEY, STORY_PROP_FRAME[key]).setDisplaySize(size, size);
    const basket = key.startsWith('basket') ? paintedBasket(scene, key) : undefined;
    if (basket) return scene.add.image(0, 0, basket).setDisplaySize(size, size);
  }
  return drawnStoryPicture(scene, key, size);
}

/** Paint once per look in a 100-unit square, oversampled for the sticker book (the fallback when the painting is missing). */
function drawnStoryPicture(scene: Phaser.Scene, key: string, size: number): Phaser.GameObjects.Image {
  const texture = 'lantern.story.' + key;
  if (!scene.textures.exists(texture)) {
    const canvas = createCanvasTexture(scene, texture, 256, 256)!;
    const c = canvas.context;
    c.scale(2.56, 2.56);
    c.lineJoin = c.lineCap = 'round';
    const ink = '#603b32', cream = '#fff5cf', gold = '#ffc353', red = '#ed6342';
    function paint(color: string, width = 2.5) {
      c.fillStyle = color;
      c.fill();
      if (width) {
        c.strokeStyle = ink;
        c.lineWidth = width;
        c.stroke();
      }
    }
    function oval(x: number, y: number, w: number, h: number, color: string, width = 2.5) {
      c.beginPath();
      c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      paint(color, width);
    }
    function path(d: string, color: string, width = 3) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(new Path2D(d));
    }
    function turnip(clean: boolean) {
      path('M49 38 Q45 19 25 17 M50 36 Q55 14 71 14 M50 34 L49 7', '#628537', 12);
      oval(50, 57, 35, 29, clean ? '#b05198' : '#915634');
      path('M45 84 Q56 87 49 93', clean ? cream : ink, 7);
      oval(50, 65, 31, 19, clean ? cream : '#be8254', 0);
      if (clean) path('M77 9 V33 M65 21 H89', '#fffde9', 5);
      else for (const x of [28, 45, 66]) oval(x, 51 + x % 13, 9, 10, '#764128', 0);
      oval(34, 40, 7, 4, '#ffffff80', 0);
    }
    function spiral() {
      oval(50, 50, 43, 41, '#ffb887');
      oval(60, 72, 28, 14, '#984962');
      path('M79 63 C104 22 35 -5 21 39 S74 86 68 47 Q62 27 46 38 Q35 48 49 53', cream, 8);
      path('M77 66 C101 25 38 -2 25 40 S70 80 64 48 Q60 33 47 42', '#d56458', 3);
    }
    function steam() {
      for (const x of [29, 50, 71]) {
        path('M'+x+' 36 q12 -9 2 -16 q-7 -7 1 -14', '#94674666', 8);
        path('M'+x+' 36 q12 -9 2 -16 q-7 -7 1 -14', '#fffdf1', 5);
      }
    }
    if (key === 'button') {
      oval(50, 53, 44, 42, '#aa552b');
      oval(50, 48, 44, 42, '#ffce7a');
      oval(50, 48, 36, 34, '#cf7738', 1);
      oval(50, 51, 34, 30, '#edaa58', 0);
      path('M22 36 Q47 19 78 35 M24 68 Q45 55 77 65 M19 56 Q38 39 82 51', '#c98442', 2);
      path('M17 30 Q28 9 56 11', cream, 3);
      for (const x of [39,61]) for (const y of [40,60]) {
        oval(x,y+2,6,6,cream,0);
        oval(x,y,6,6,ink,0);
      }
    } else if (key === 'vest') {
      const cut = new Path2D('M17 16 L34 10 L50 30 L67 10 L84 16 Q77 39 94 58 L89 85 L57 91 L50 83 L43 91 L10 85 L6 58 Q23 39 17 16Z');
      c.fillStyle = '#307b78';
      c.fill(cut);
      c.save();
      c.clip(cut);
      c.fillStyle = '#cd6448';
      c.fillRect(0,53,50,42);
      c.fillStyle = '#e6a745';
      c.fillRect(50,0,60,53);
      c.setLineDash([4,4]);
      path('M7 53 H93 M50 27 V86 M12 80 L41 85 M58 85 L89 80',cream,2);
      c.restore();
      c.lineWidth = 3;
      c.strokeStyle = ink;
      c.stroke(cut);
      oval(50,55,15,15,'#603b32aa',0);
      c.setLineDash([4,4]);
      c.strokeStyle = cream;
      c.beginPath();
      c.arc(50,55,15,0,Math.PI*2);
      c.stroke();
    } else if (key === 'mirror') {
      oval(50,50,36,49,ink,0);
      oval(50,49,34,47,'#d28a46');
      oval(50,49,31,44,'#ffdd87',0);
      oval(50,49,28,41,'#b5e1df');
      path('M27 41 L47 15 M29 50 L54 18 M60 80 L71 65','#ffffff95',3);
      oval(50,5,5,4,red,1);
    } else if (key === 'boots' || key === 'snow') {
      oval(50,72,48,14,'#ba7041');
      for (const x of [8,34]) {
        path('M'+x+' 31 v24 q0 8 21 8', ink, 16);
        path('M'+x+' 31 v24 q0 8 21 8', '#ab4542', 12);
        oval(x+1,30,8,4,cream,1);
      }
      oval(61,67,34,10,'#c5e6ee',0);
      if (key === 'snow') {
        oval(70,56,24,18,'#f5ffff',0);
        oval(48,62,19,12,'#f5ffff',0);
      }
    } else if (key === 'sewing') {
      path('M19 56 C15 0 85 0 81 56',ink,10);
      path('M19 56 C15 0 85 0 81 56',gold,5);
      oval(50,61,44,30,'#bf753e');
      for (const y of [68,78]) path('M17 '+y+' q32 14 66 0',gold,3);
      oval(50,53,46,16,gold);
      oval(50,49,41,15,'#a64049');
      oval(50,44,37,15,'#eb7371',0);
      path('M24 46 Q51 58 79 46',cream,2);
    } else if (key === 'spiral') spiral();
    else if (key === 'muddy' || key === 'clean') turnip(key === 'clean');
    else if (key.startsWith('basket')) {
      path('M10 60 Q50 -18 90 60', ink, 7);
      oval(50, 62, 47, 29, '#cb7b37');
      [...key.slice(6)].forEach((look, i) => {
        c.save();
        c.translate(2 + 26*i, i === 1 ? 1 : 18);
        c.scale(.44, .54);
        turnip(look === 'c');
        c.restore();
      });
      path('M8 65 Q50 87 92 65', gold, 8);
    } else if (key === 'barrel') {
      c.beginPath();
      c.roundRect(10, 17, 80, 79, 20);
      paint('#cb8141');
      path('M26 38 V87 M49 39 V93 M73 39 V86', '#92532f', 4);
      path('M12 51 Q50 65 88 51 M14 77 Q50 91 86 77', '#535164', 7);
      oval(50, 25, 41, 17, '#f2bd72');
      oval(50, 26, 35, 12, '#4bbaca');
      path('M23 25 Q34 18 45 23 T72 23', '#dcffff', 4);
      oval(70, 8, 5, 5, '#96ecff', 1);
    } else if (key === 'bowl' || key.startsWith('pot')) {
      const pot = key !== 'bowl';
      if (pot) {
        oval(50, 84, 43, 12, '#827368');
        path('M26 83 L37 73 L49 87 L63 74 L73 84', gold, 8);
        path('M6 47 H94', ink, 11);
      }
      c.beginPath();
      c.moveTo(9, 44);
      c.bezierCurveTo(11, 101, 89, 101, 91, 44);
      paint(pot ? '#435169' : '#39a59e');
      path('M18 63 Q50 78 82 63', pot ? '#708398' : cream, 5);
      oval(50, 44, 42, 14, key === 'pot' ? '#67768a' : gold);
      if (key === 'pot') oval(50, 30, 11, 6, ink);
      else {
        for (const x of [28,49,65]) oval(x, 41+x%7, 6, 4, cream, 0);
        if (pot) path('M52 47 L79 10', '#ae5d2d', 8);
        steam();
      }
    } else if (key === 'mound') {
      oval(50, 69, 47, 14, '#cd9151');
      c.beginPath();
      c.moveTo(4, 68);
      c.quadraticCurveTo(50, -22, 96, 68);
      paint('#ffda86');
      path('M22 52 Q42 22 60 33', cream, 6);
      for (const x of [28,43,56,62,79]) oval(x, 46 + x%19, 2, 2, '#c68641', 0);
    } else if (key === 'crab' || key === 'snug') {
      c.save();
      c.translate(key === 'snug' ? 15 : 41, 1);
      c.scale(key === 'snug' ? .78 : .42, key === 'snug' ? .78 : .42);
      spiral();
      c.restore();
      path('M14 89 L27 71 H73 L86 89 M31 91 L39 77 H61 L69 91', ink, 7);
      oval(50, 66, 32, 22, red);
      for (const x of [37,63]) {
        oval(x, 49, 10, 12, cream);
        oval(x-2, 49, 5, 7, '#382339', 0);
        oval(x, 46, 2, 2, 'white', 0);
      }
      for (const x of [14,86]) {
        oval(x, 62, 12, 14, red);
        path('M'+(x-5)+' 47 l5 9 5 -9', ink);
      }
      path(key === 'snug' ? 'M40 68 Q50 81 60 68' : 'M44 73 Q50 68 56 73', ink);
    }
    canvas.refresh();
  }
  return scene.add.image(0, 0, texture).setDisplaySize(size, size);
}
