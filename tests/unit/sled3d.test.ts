// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(__dirname, '..', '..', 'art', '3d', 'sled');
const path = join(dir, 'sled.glb');
const names = ['ground_back', 'ground_front', 'rope', 'seat_back', 'seat_front', 'sled'];

interface SledGlb {
  nodes: { name: string; translation?: number[]; children?: number[]; mesh?: number }[];
  meshes: { primitives: { indices: number; mode?: number; material: number; attributes: { POSITION: number } }[] }[];
  materials: unknown[];
  accessors: { count: number; min: number[]; max: number[] }[];
}

describe('the standalone 3D sled', () => {
  it('is a complete GLB within the file budget', () => {
    expect(existsSync(path)).toBe(true);
    const bytes = readFileSync(path);
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    expect(bytes.readUInt32LE(4)).toBe(2);
    expect(bytes.readUInt32LE(8)).toBe(bytes.length);
    expect(bytes.length).toBeLessThanOrEqual(400_000);
    expect(bytes.toString('ascii', 16, 20)).toBe('JSON');
    const bin = 20 + bytes.readUInt32LE(12);
    expect(bytes.toString('ascii', bin + 4, bin + 8)).toBe('BIN\0');
    expect(bin + 8 + bytes.readUInt32LE(bin)).toBe(bytes.length);
  });

  it('matches the recorded anchor positions, dimensions, material and triangle budget', () => {
    const bytes = readFileSync(path);
    const glb: SledGlb = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    const info = JSON.parse(readFileSync(join(dir, 'sled.json'), 'utf8'));
    expect(info).toMatchObject({ bytes: bytes.length, units: 'metres', forward: '+X', up: '+Z' });
    expect(glb.nodes.map((node) => node.name).sort()).toEqual(names);
    const root = glb.nodes.find((node) => node.name === 'sled')!;
    expect(root.children?.map((i) => glb.nodes[i]!.name).sort()).toEqual(names.slice(0, -1));
    expect(info.nodes).toEqual(Object.fromEntries(glb.nodes.map((n) => [n.name, n.translation ?? [0, 0, 0]])));
    expect(info.nodes.seat_front[0]).toBeGreaterThan(info.nodes.seat_back[0]);
    expect(info.nodes.ground_front[2]).toBe(0);
    expect(info.nodes.ground_back[2]).toBe(0);

    expect(glb.materials).toHaveLength(1);
    expect(glb.meshes).toHaveLength(1);
    expect(root.mesh).toBe(0);
    const { primitives } = glb.meshes[0]!;
    expect(primitives).toHaveLength(1);
    const primitive = primitives[0]!;
    expect(primitive.material).toBe(0);
    expect(primitive.mode ?? 4).toBe(4); // glTF TRIANGLES
    const triangles = glb.accessors[primitive.indices]!.count / 3;
    expect(Number.isInteger(triangles)).toBe(true);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(15_000);
    expect(info.triangles).toBe(triangles);
    const positions = glb.accessors[primitive.attributes.POSITION]!;
    expect(info.size).toHaveLength(3);
    for (const axis of [0, 1, 2]) {
      expect(info.size[axis]).toBeCloseTo(positions.max[axis]! - positions.min[axis]!, 5);
    }
  });
});
