// @vitest-environment node
// Story gpu3d-10: the 3D village kit and its tools (tools/village3d, art/3d/village).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const TOOLS = join(ROOT, 'tools', 'village3d');
const KIT = join(ROOT, 'art', '3d', 'village');
const MiB = 1024 * 1024;

/** Every file under a folder, recursively. */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** The JSON chunk of a binary glTF. */
function glbJson(path: string) {
  const b = readFileSync(path);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  expect(b.readUInt32LE(4)).toBe(2);
  const len = b.readUInt32LE(12);
  expect(b.toString('ascii', 16, 20)).toBe('JSON');
  return JSON.parse(b.toString('utf8', 20, 20 + len));
}

describe('village3d env.sh keeps every cache under /pantheon', () => {
  const env = readFileSync(join(TOOLS, 'env.sh'), 'utf8');
  const exported = new Map<string, string>();
  for (const m of env.matchAll(/^export ([A-Za-z0-9_]+)=("?)([^"\n]*)\2/gm)) exported.set(m[1], m[3]);
  const home = env.match(/^_home="([^"]+)"/m)?.[1];

  /** The file's own default work area: `${VILLAGE3D_SCRATCH:-<default>}`. */
  const scratch = (exported.get('VILLAGE3D_SCRATCH') ?? '').replace(/^\$\{VILLAGE3D_SCRATCH:-([^}]+)\}$/, '$1');
  /** Expands $VILLAGE3D_SCRATCH and $_home with the file's own defaults. */
  const resolve = (value: string) =>
    value.replace('$_home', home ?? '<unset>').replace(/\$VILLAGE3D_SCRATCH/g, scratch);

  it('pins Blender, Hugging Face, torch, XDG, pip and the temp dir', () => {
    expect(scratch).toMatch(/^\/pantheon\/scratch\//);
    expect(resolve(home ?? '')).toBe(`${scratch}/home`);
    const pinned = [
      'BLENDER_USER_CONFIG',
      'BLENDER_USER_SCRIPTS',
      'BLENDER_USER_DATAFILES',
      'HF_HOME',
      'TORCH_HOME',
      'XDG_CACHE_HOME',
      'XDG_CONFIG_HOME',
      'PIP_CACHE_DIR',
      'UV_CACHE_DIR',
      'MESA_SHADER_CACHE_DIR',
      'npm_config_cache',
      'TMPDIR',
    ];
    for (const name of pinned) {
      expect(exported.has(name), name).toBe(true);
      expect(resolve(exported.get(name)!), name).toMatch(/^\/pantheon\/scratch\//);
    }
  });

  it('runs heavy steps niced and Blender with factory settings', () => {
    expect(env).toMatch(/v3d_blender\(\) \{ nice -n 10 "\$BLENDER" --factory-startup/);
    expect(env).toMatch(/v3d_python\(\) \{ nice -n 10 /);
  });

  it('no village3d script writes to a home folder', () => {
    for (const f of walk(TOOLS).filter((p) => /\.(py|sh|mjs)$/.test(p))) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/\/home\/|expanduser\(|~\/\.|os\.environ\["HOME"\]/);
    }
  });
});

describe('the painting camera solve', () => {
  const cam = JSON.parse(readFileSync(join(TOOLS, 'data', 'camera.json'), 'utf8'));

  it('reprojects the cabin corners within 4 px', () => {
    expect(cam.image_size).toEqual([1376, 768]);
    expect(cam.error_px.corners_max).toBeLessThan(4);
    expect(cam.error_px.corners_rms).toBeLessThanOrEqual(cam.error_px.corners_max);
    expect(cam.points.length).toBeGreaterThanOrEqual(12);
  });

  it('is a plausible camera over the village', () => {
    expect(cam.camera.pitch_deg).toBeGreaterThan(20);
    expect(cam.camera.pitch_deg).toBeLessThan(60);
    expect(cam.camera.location_m[2]).toBeGreaterThan(10);
    expect(Object.keys(cam.cabins_m).sort()).toEqual(['center', 'left', 'right']);
  });
});

describe('art/3d/village kit', () => {
  const glb = join(KIT, 'village.glb');

  it('stays under the 25 MiB budget', () => {
    const total = walk(KIT).reduce((n, f) => n + statSync(f).size, 0);
    expect(total).toBeLessThanOrEqual(25 * MiB);
  });

  it('is a glTF 2.0 binary with WebP textures, unlit materials and the painting camera', () => {
    expect(existsSync(glb)).toBe(true);
    const j = glbJson(glb);
    expect(j.extensionsUsed).toEqual(expect.arrayContaining(['EXT_texture_webp', 'KHR_materials_unlit']));
    expect(j.images.length).toBeGreaterThan(0);
    for (const im of j.images) expect(im.mimeType).toBe('image/webp');
    for (const m of j.materials) expect(Object.keys(m.extensions ?? {})).toContain('KHR_materials_unlit');
    expect(j.cameras).toHaveLength(1);
    expect(j.cameras[0].type).toBe('perspective');
  });

  it('holds the three cabins, the terrain, the arch, the sled and every pine', () => {
    const j = glbJson(glb);
    const names: string[] = j.nodes.map((n: { name?: string }) => n.name ?? '');
    for (const want of ['cabin_center', 'cabin_right', 'cabin_left', 'terrain', 'arch', 'sled']) {
      expect(names.some((n) => n === want || n.startsWith(`${want}.`)), want).toBe(true);
    }
    const pines = JSON.parse(readFileSync(join(TOOLS, 'data', 'pines.json'), 'utf8'));
    const nPines = pines.painted.length + pines.stand.length;
    expect(names.filter((n) => n.startsWith('pine_')).length).toBe(nPines);
  });

  it('records how it was made', () => {
    const info = JSON.parse(readFileSync(join(KIT, 'village.json'), 'utf8'));
    expect(info.bytes).toBe(statSync(glb).size);
    expect(info.objects.cabins).toEqual(['cabin_center', 'cabin_left', 'cabin_right']);
  });
});
