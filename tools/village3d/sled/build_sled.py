"""Build the Z-up sled asset in Blender. All profiles below use the same drawing grid."""
import json
import math
import os
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

OUT = Path(__file__).resolve().parents[3] / "art/3d/sled"
P = dict(metres_per_unit=0.0075, length_scale=.978, height_scale=.934, origin_x=140, deck_length=280, deck_width=208,
         deck_height=121, plank_thickness=16, gap=2.6, rake=23, rise=83,
         runner_spacing=180, runner_width=28, runner_height=25, rear_leg=27,
         front_leg=231, tail=-39, grain_seed=381)
S = P["metres_per_unit"]


def local(x, y, z):
    return Vector(((x - P["origin_x"]) * S * P["length_scale"], y * S, z * S * P["height_scale"]))


def anchors():
    h = P["deck_height"]
    return {"seat_back": local(69, 0, h), "seat_front": local(194, 0, h),
            "rope": local(P["front_leg"] + 36, 0, h - 25),
            "ground_back": local(P["rear_leg"], 0, 0),
            "ground_front": local(P["front_leg"], 0, 0)}


def wood():
    """Layer wandering growth rings, short streaks and pores in board coordinates."""
    path = Path(os.environ["VILLAGE3D_SCRATCH"]) / "honey.jpg"
    rng = np.random.default_rng(P["grain_seed"])
    n = 768
    v, u = np.mgrid[:n, :n]

    def noise(columns, rows):
        # Bilinear value noise, much longer in the direction of the grain.
        f = rng.normal(size=(rows + 1, columns + 1))
        x, y = u * columns / n, v * rows / n
        i, j = x.astype(int), y.astype(int)
        x, y = x - i, y - j
        return ((1-x) * f[j, i] + x * f[j, i+1]) * (1-y) + ((1-x) * f[j+1, i] + x * f[j+1, i+1]) * y

    rings = v * .32 + 2.4 * noise(4, 14) + .5 * noise(8, 32)
    tone = (7 * noise(5, 60) + 11 * noise(24, 400) + 9 * noise(64, 720)
            + 5 * np.sin(rings) - 14 * np.maximum(0, np.sin(rings * 1.7))**9
            + rng.normal(0, 2, (n, n)))
    rgb = np.clip(([201, 135, 77] + tone[:, :, None] * [.93, 1, .9]) / 255, 0, 1)
    img = bpy.data.images.new("honey", n, n, alpha=False, float_buffer=True)
    pixels = np.ones((n, n, 4), np.float32)
    pixels[:, :, :3] = ((rgb + .055) / 1.055)**2.4
    img.pixels.foreach_set(pixels.ravel())
    # Save as sRGB once. Use the same JPEG for the GLB, stills and village bake.
    scene = bpy.context.scene
    settings = scene.render.image_settings
    mode = settings.color_mode
    old = settings.file_format, settings.quality, scene.view_settings.view_transform
    settings.file_format, settings.quality, scene.view_settings.view_transform = "JPEG", 91, "Standard"
    img.save_render(str(path), scene=scene)
    settings.file_format, settings.quality, scene.view_settings.view_transform = old
    settings.color_mode = mode
    bpy.data.images.remove(img)
    return bpy.data.images.load(str(path))


class Joinery:
    def __init__(self):
        self.verts, self.faces, self.uvs = [], [], []

    def sweep(self, path, width, bevel, offset, cross=False, cap=None):
        """Sweep a rounded rectangle. Each station gives centre, tangent and thickness.
        Round both cut ends too. U follows arc length, V wraps the section.
        """
        cap = cap or bevel
        start = len(self.verts)
        distance = 0
        rings = []
        for k, (point, tangent, height) in enumerate(path):
            t = Vector(tangent).normalized()
            b = Vector((-1, 0, 0) if cross else (0, 1, 0))
            normal = t.cross(b)
            if k:
                distance += (point - path[k-1][0]).length
            # Roll the perimeter onto the end face along a quarter circle.
            angles = [-90, -60, -30, 0] if not k else [0, 30, 60, 90] if k == len(path)-1 else [0]
            for a in angles:
                end = cap * math.sin(math.radians(a))
                radius = max(.05, bevel - cap + cap * math.cos(math.radians(a)))
                ring = []
                for quadrant in range(4):
                    cy = (width / 2 - bevel) * (1 if quadrant in (0, 3) else -1)
                    cz = (height / 2 - bevel) * (1 if quadrant < 2 else -1)
                    for l in range(4):
                        theta = math.radians(90 * quadrant + 30 * l)
                        y, z = cy + radius * math.cos(theta), cz + radius * math.sin(theta)
                        q = point + t * end + b * y + normal * z
                        self.verts.append(local(*q))
                        ring.append((y, z))
                rings.append((distance + end, ring))
        n = len(rings[0][1])
        section = np.array(rings[3][1])
        distances = np.linalg.norm(np.roll(section, -1, axis=0) - section, axis=1)
        across = np.r_[0, distances.cumsum()] / distances.sum()
        for k, (d, ring) in enumerate(rings):
            base = start + k * n
            if k:
                for i in range(n):
                    j = (i + 1) % n
                    self.faces.append((base-n+i, base-n+j, base+j, base+i))
                    self.uvs.extend((.03 + rings[row][0] / 760, offset * .42 + across[col] * .69)
                                    for row, col in [(k-1, i), (k-1, i+1), (k, i+1), (k, i)])
            if k == 0 or k == len(rings)-1:
                ids = list(range(n)) if k else list(reversed(range(n)))
                self.faces.append([base+i for i in ids])
                self.uvs.extend((.5 + ring[i][1]/300, offset + .15 + ring[i][0]/250) for i in ids)

    def plank(self, y, index):
        h = P["deck_height"] - P["plank_thickness"]/2
        w = (P["deck_width"] - 3 * P["gap"]) / 4
        radius = 23
        angle = math.radians(90-P["rake"])
        path = []
        for i in range(11):
            a = angle * (1 - i/10)
            point = Vector((17-radius*math.sin(a), y, h+radius*(1-math.cos(a))))
            t = Vector((math.cos(a), 0, -math.sin(a)))
            if not i:
                top = point + t * ((point.z - h - P["rise"]) / math.sin(a))
                path.append((top, t, P["plank_thickness"]))
            path.append((point, t, P["plank_thickness"]))
        path.append((Vector((P["deck_length"]-4, y, h)), t, P["plank_thickness"]))
        self.sweep(path, w, 3, .03 + index * .15)

    def runner(self, y):
        half = P["runner_height"]/2
        path = [(Vector((P["tail"] + 5, y, half)), (1, 0, 0), 2*half)]
        # Cubic centreline of the bent ski. The wood swells at the nose
        # and narrows again as it coils inside the volute.
        p = Vector((240, half, 2*half))
        for a, b, end, count in [
            ((310, half, 25), (363, 22, 44), (388, 58, 43), 20),
            ((403, 80, 42), (401, 108, 36), (384, 110, 31), 16),
            ((368, 112, 26), (358, 92, 21), (371, 83, 18), 14),
            ((382, 75, 17), (389, 91, 14), (381, 94, 12), 12),
        ]:
            a, b, e = Vector(a), Vector(b), Vector(end)
            for i in range(count + 1):
                if not i and len(path) > 1:
                    continue
                t = i/count
                s = 1-t
                x, z, h = s**3*p + 3*s*s*t*a + 3*s*t*t*b + t**3*e
                dx, dz, _ = s*s*(a-p) + 2*s*t*(b-a) + t*t*(e-b)
                path.append((Vector((x, y, z)), (dx, 0, dz), h))
            p = e
        self.sweep(path, P["runner_width"], 4, .64 if y < 0 else .54)
        # The inner roll closes over a round wooden pin. Its end grain
        # remains visible between the two lips of the curl.
        self.sweep([(Vector((383, yy, 89)), (0, 1, 0), 30) for yy in (y-11.5, y+11.5)],
                   30, 14.9, .17, cross=True, cap=3.5)

    def build(self, coll):
        w, h = P["deck_width"], P["deck_height"] - P["plank_thickness"]
        for i in range(4):
            self.plank((i-1.5) * (w + P["gap"]) / 4, i)
        for side in (-1, 1):
            y = side * P["runner_spacing"] / 2
            self.runner(y)
            for x in (P["rear_leg"], P["front_leg"]):
                leg = [(Vector((x, y - side * 12*t*t, 21 + (h-36)*t)), (0, 0, 1), 26)
                       for t in (0, .33, .67, 1)]
                self.sweep(leg, 23, 4, .41)
        for x in (P["rear_leg"]-10, P["front_leg"]+10):
            self.sweep([(Vector((x, y, h-10)), (0, 1, 0), 23) for y in (-96, 96)],
                       52, 4, .24, cross=True)
        self.sweep([(Vector((-40, y, h + P["rise"] - 7)), (0, 1, 0), 22) for y in (-98, 98)],
                   21, 4, .34, cross=True)
        mesh = bpy.data.meshes.new("Bent ash")
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set("use_smooth", [True]*len(mesh.polygons))
        uv = mesh.uv_layers.new(name="Wood")
        uv.data.foreach_set("uv", np.array(self.uvs, dtype=np.float32).ravel())
        obj = bpy.data.objects.new("sled", mesh)
        coll.objects.link(obj)
        return obj


def build(coll):
    obj = Joinery().build(coll)
    mat = bpy.data.materials.new("Honey ash")
    mat.use_nodes = True
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = wood()
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .52
    tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    obj.data.materials.append(mat)
    for name, pos in anchors().items():
        marker = bpy.data.objects.new(name, None)
        coll.objects.link(marker)
        marker.parent, marker.location = obj, pos
        marker.empty_display_size = .05
    bpy.context.view_layer.update()
    return obj


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = build(bpy.context.scene.collection)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "sled.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=False,
                              export_image_format="AUTO", export_animations=False)
    info = dict(units="metres", forward="+X", up="+Z", size=list(obj.dimensions),
                triangles=len(obj.data.loop_triangles), bytes=path.stat().st_size,
                nodes={o.name: list(o.location) for o in [obj, *obj.children]}, parameters=P)
    (OUT / "sled.json").write_text(json.dumps(info, indent=2) + "\n")
    print(info)


if __name__ == "__main__":
    export()
