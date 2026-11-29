import type Phaser from 'phaser';

/** All art for the scaffold is drawn in code: simple, rounded, original placeholder shapes. */
export const Tex = {
  Guide: 'guide',
  Door: 'door',
  HomeDoor: 'home-door',
  Star: 'star',
  Speaker: 'speaker',
  SpeakerOff: 'speaker-off',
  Cloud: 'cloud',
} as const;

export function makeTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  // Guide: a round, friendly teal buddy with a leaf sprout. Placeholder until the real guide is designed.
  g.clear();
  g.fillStyle(0x2a8f7a, 1).fillEllipse(60, 132, 70, 16); // feet shadow-ish base
  g.fillStyle(0x3cc7a8, 1).fillCircle(60, 78, 52);
  g.fillStyle(0xffffff, 1).fillCircle(42, 70, 14).fillCircle(78, 70, 14);
  g.fillStyle(0x23354d, 1).fillCircle(45, 72, 7).fillCircle(81, 72, 7);
  g.lineStyle(5, 0x23354d, 1).beginPath();
  g.arc(60, 92, 14, 0.2, Math.PI - 0.2, false);
  g.strokePath();
  g.fillStyle(0xff9fb0, 0.8).fillCircle(30, 92, 7).fillCircle(90, 92, 7);
  g.fillStyle(0x6fd14f, 1).fillEllipse(70, 22, 30, 14).fillEllipse(50, 20, 22, 12);
  g.lineStyle(4, 0x4a9e35, 1).lineBetween(60, 28, 60, 14);
  g.generateTexture(Tex.Guide, 120, 142);

  // Door/portal: an arch with a glowing swirl inside.
  g.clear();
  g.fillStyle(0x7a4a2a, 1).fillRoundedRect(0, 0, 140, 200, { tl: 70, tr: 70, bl: 8, br: 8 });
  g.fillStyle(0xffffff, 1).fillRoundedRect(14, 14, 112, 186, { tl: 56, tr: 56, bl: 0, br: 0 });
  g.fillStyle(0x9ad8ff, 1).fillCircle(70, 90, 40);
  g.fillStyle(0xd9f2ff, 1).fillCircle(70, 90, 24);
  g.fillStyle(0xffffff, 1).fillCircle(70, 90, 10);
  g.generateTexture(Tex.Door, 140, 200);

  // Home door: a little house shape, read without words.
  g.clear();
  g.fillStyle(0xe85d5d, 1).fillTriangle(0, 60, 60, 0, 120, 60);
  g.fillStyle(0xfff3d6, 1).fillRect(14, 58, 92, 82);
  g.fillStyle(0x7a4a2a, 1).fillRoundedRect(44, 84, 32, 56, { tl: 16, tr: 16, bl: 0, br: 0 });
  g.generateTexture(Tex.HomeDoor, 120, 140);

  // Star: activity spot placeholder.
  g.clear();
  g.fillStyle(0xffd34d, 1).lineStyle(6, 0xe0a100, 1);
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 56 : 24;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push({ x: 60 + r * Math.cos(a), y: 62 + r * Math.sin(a) });
  }
  g.fillPoints(pts, true).strokePoints(pts, true);
  g.generateTexture(Tex.Star, 120, 124);

  // Speaker icons for the mute button.
  const speaker = (off: boolean) => {
    g.clear();
    g.fillStyle(0xffffff, 1).fillCircle(44, 44, 42);
    g.lineStyle(4, 0x23354d, 1).strokeCircle(44, 44, 41);
    g.fillStyle(0x23354d, 1).fillRect(20, 34, 14, 20).fillTriangle(30, 44, 48, 22, 48, 66);
    g.lineStyle(5, off ? 0xe85d5d : 0x23354d, 1);
    if (off) {
      g.lineBetween(56, 32, 72, 56).lineBetween(72, 32, 56, 56);
    } else {
      g.beginPath();
      g.arc(50, 44, 12, -0.9, 0.9, false);
      g.strokePath();
      g.beginPath();
      g.arc(50, 44, 22, -0.9, 0.9, false);
      g.strokePath();
    }
    g.generateTexture(off ? Tex.SpeakerOff : Tex.Speaker, 88, 88);
  };
  speaker(false);
  speaker(true);

  g.clear();
  g.fillStyle(0xffffff, 0.95).fillCircle(40, 50, 30).fillCircle(80, 40, 38).fillCircle(120, 52, 28).fillRect(40, 50, 80, 30);
  g.generateTexture(Tex.Cloud, 160, 90);

  g.destroy();
}
