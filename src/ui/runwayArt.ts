import { rack, slot, slots, type Cloth, type Layer, type Look, type Piece } from '../core/runway';
import { patternStamp } from '../core/studioPrint';
import { PLUSH_HAT_ANCHORS } from '../core/lantern/plushAnchors';

type Brush = CanvasRenderingContext2D;
export const colors = { rose: '#eb6581', gold: '#ffbd46', mint: '#44bfa3', blue: '#4998df', purple: '#9e79df', cream: '#fff0bf' };
export const symbols = { rose: '♥', gold: '☀', mint: '◆', blue: '●', purple: '★', cream: '▲' };

export function swatch(c: Brush, cloth: Cloth) {
  c.fillStyle = colors[cloth.dye];
  c.fillRect(0,0,100,100);
  if (cloth.fabric) {
    const sample = patternStamp(cloth.fabric);
    for (let y=0; y<100; y+=2) for (let x=0; x<100; x+=2) {
      c.fillStyle = 'rgb(' + sample(x/100,y/100).join(',') + ')';
      c.fillRect(x,y,2,2);
    }
    return;
  }
  c.fillStyle = '#ffffffa8';
  c.font = '18px sans-serif';
  for (let y=0; y<100; y+=20) for (let x=0; x<100; x+=20) {
    if (cloth.print === 'checks' && (x+y)%40) c.fillRect(x,y,20,20);
    if (cloth.print === 'stripes') c.fillRect(x,y,20,8);
    if (cloth.print === 'dots') { c.beginPath(); c.arc(x+10,y+10,5,0,7); c.fill(); }
    if (cloth.print === 'hearts') c.fillText('♥',x+2,y+17);
  }
}

const bow = 'M50 48 Q0 0 8 50 Q0 100 50 56 Q100 100 92 50 Q100 0 50 48Z';
const shapes: Partial<Record<Piece, string>> = {
  leggings:'M18 6H82L84 95H59L50 36L41 95H16Z',
  overalls:'M20 2H32V20H68V2H80L90 95H55L50 62L45 95H10Z',
  sundress:'M28 4H36V21H64V4H72L70 39L96 90Q50 100 4 90L30 39Z',
  pinafore:'M22 6H34Q50 46 66 6H78L71 41L86 91H14L29 41Z',
  gown:'M28 6Q50 26 72 6L65 42Q96 60 97 91Q50 100 3 91Q4 60 35 42Z',
  kimono:'M35 5L4 19V61H21L28 32L24 95H76L72 32L79 61H96V19L65 5Z',
  'tank top':'M22 4H35Q50 49 65 4H78Q69 33 83 41V94H17V41Q31 33 22 4Z',
  blouse:'M34 8Q50 27 66 8Q103 14 91 44L78 48L74 34L84 88Q50 95 16 88L26 34L22 48L9 44Q-3 14 34 8Z',
  'denim vest':'M26 6L39 4L50 34L61 4L74 6Q65 37 86 43L83 91L53 86L50 77L47 86L17 91L14 43Q35 37 26 6Z',
  cardigan:'M28 6L40 5L50 37L60 5L72 6L99 63L82 72L72 39L83 96L55 96L50 40L45 96H17L28 39L18 72L1 63Z',
  beret:'M15 70Q-14 25 48 24L50 13L56 14L55 24Q115 44 83 79Z',
  sunhat:'M5 68L24 54Q30 4 50 24Q76 6 79 54L96 68Q50 89 5 68Z',
  'cowboy hat':'M5 48Q19 65 28 47L32 18L51 26L70 18L74 49Q82 64 96 48Q92 91 5 73Z',
  'wizard hat':'M4 83L23 69L56 5L78 69L96 83Z',
  visor:'M12 40H83L96 66L12 55Z',
  earmuffs:'M8 56Q50 -30 92 56V86H74V49Q50 12 26 49V86H8Z',
  beanie:'M10 82Q12 16 50 22Q88 16 90 82Z',
  bonnet:'M8 88Q0 6 50 10Q100 6 92 88L72 68Q50 0 28 68Z',
  bow, 'bow tie':bow, bandana:'M5 20Q50 44 95 20L52 90Z',
  sash:'M6 75L85 8L95 29L18 96Z', belt:'M4 40H96V65H4Z',
  scarf:'M6 22H94V54H74L86 96H62L50 54H6Z',
  necklace:'M4 13Q50 120 96 13Q50 144 4 13Z',
  curls:'M10 80Q-6 45 18 40Q10 10 40 25Q55 0 68 25Q96 20 87 47Q107 67 91 80Q50 39 10 80Z',
  bangs:'M6 80Q10 8 50 16Q90 8 94 80L64 50L55 78L39 50Z',
  pigtails:'M4 92Q1 14 37 37L50 20L63 37Q99 14 96 92L75 66Q50 30 25 66Z',
  'pleated skirt':'M25 10H75L96 90H4Z', 'wrap skirt':'M21 10H79L87 74L9 91Z',
  tutu:'M25 10H75L97 63L81 80L64 68L50 84L34 68L19 80L3 63Z',
  cape:'M36 8H64L96 94L53 72L4 94Z', poncho:'M43 6H57L97 66L50 96L3 66Z',
  'paw hearts':'M50 90Q-30 20 22 15Q42 10 50 32Q58 10 78 15Q130 20 50 90Z',
  'paw polish':'M6 68Q4 12 26 42Q50 -9 74 42Q96 12 94 68Q50 107 6 68Z',
};

function path(p: Piece, i: number) {
  if (shapes[p]) return shapes[p];
  if (slot(p) === 'shoes') {
    const y = [6,14,54,44,61,9,65,50][i];
    return 'M16 '+y+'H67V55Q98 56 95 90H12Z';
  }
  if (slot(p) === 'bottom' || p === 'jumpsuit' || p === 'overalls') {
    const y = p === 'shorts' ? 57 : p === 'culottes' ? 77 : 94;
    return 'M15 6H85L92 '+y+'H55L50 40L45 '+y+'H8Z';
  }
  const flare = slot(p) === 'full' ? 6 : 20;
  const sleeve = [38,46,62,33,18,70,77,25][i];
  const hem = p === 'bolero' ? 55 : p === 'silk tunic' ? 99 : 88;
  return 'M34 7Q50 27 66 7L86 15L98 '+sleeve+'L78 '+(sleeve+5)+'L75 37L'+(100-flare)+' '+hem+'H'+flare+'L25 37L22 '+(sleeve+5)+'L2 '+sleeve+'L14 15Z';
}

/** Flat sewing patterns shared between rack, mirror and village. */
export function cutout(c: Brush, l: Layer) {
  const p = l.piece, s = slot(p), i = (rack[s] as readonly Piece[]).indexOf(p);
  const outline = new Path2D(path(p,i));
  c.save();
  c.lineJoin = 'round';
  c.strokeStyle = '#56334c';
  c.lineWidth = 5;
  c.stroke(outline);
  c.clip(outline);
  swatch(c,l);
  c.lineWidth = 3;
  c.strokeStyle = '#583551b0';
  const seam = (d: string) => c.stroke(new Path2D(d));
  if (s === 'coat' || ['blouse','shirt','polo'].includes(p)) {
    seam('M27 6L39 34L50 18L61 34L73 6M50 18V94');
    c.fillStyle = '#fff4ce';
    for (let y=34; y<84; y+=18) { c.beginPath(); c.arc(55,y,4,0,7); c.fill(); }
  }
  if (p === 'sweater' || p === 'parka') seam('M20 72H80M20 81H80M20 59L35 43L50 59L65 43L80 59');
  if (p === 'polo') seam('M30 6L50 32L70 6');
  if (p === 'raincoat') seam('M10 68H90M10 76H90');
  if (p === 'blazer') seam('M20 6L39 55L63 7M74 7L52 43');
  if (s === 'full' || s === 'bottom') seam('M9 20H91');
  if (p === 'pleated skirt') seam('M32 20L20 90M44 20L40 90M56 20L60 90M68 20L80 90');
  if (p === 'kimono' || p === 'wrap skirt') seam('M26 4L74 92M74 4L50 48');
  if (p === 'denim vest' || p === 'jeans') seam('M22 30V48L39 44V30ZM78 30V48L61 44V30Z');
  if (s === 'shoes') seam('M7 82H97M10 24H70');
  if (p === 'cowboy boots') seam('M15 27L43 48L67 27');
  if (p === 'sneakers') seam('M43 47L66 66M66 47L43 66');
  if (p === 'hoodie') seam('M15 8Q50 75 85 8M32 64H68V83H32Z');
  if (p === 'jersey') seam('M20 15V78M80 15V78M40 40H60V66H40Z');
  c.restore();
}

export function dress(c: Brush, skin: string, look: Look) {
  const crown = 308 + (PLUSH_HAT_ANCHORS[skin]?.[0]?.y ?? -245);
  for (const s of slots) {
    const layer = look.find(l => slot(l.piece) === s);
    if (!layer) continue;
    const draw = (x:number,y:number,w:number,h:number) => {
      c.save(); c.translate(x-w/2,y); c.scale(w/100,h/100); cutout(c,layer); c.restore();
    };
    switch (s) {
      case 'bottom': draw(128,247,132,50); break;
      case 'top': draw(128,208,152,60); break;
      case 'full': draw(128,205,158,96); break;
      case 'coat': draw(128,207,167,70); break;
      case 'trim': draw(128,layer.piece === 'belt' ? 241 : 203,119,layer.piece === 'sash' ? 80 : 43); break;
      case 'shoes': draw(92,271,61,39); draw(164,271,61,39); break;
      case 'hair': draw(128,crown-22,176,79); break;
      case 'hat':
        if (layer.piece === 'bow') draw(183,crown,68,60);
        else draw(128,crown-52,158,92);
        break;
      case 'nails': draw(48,243,28,24); draw(208,243,28,24); break;
    }
  }
}
