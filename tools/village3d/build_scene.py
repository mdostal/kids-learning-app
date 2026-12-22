"""
Blender: build the 3D village from the solved painting and render the test move (story gpu3d-10,
design §B2). Grown from tools/arrival/render.py (the designed camera-projection source).

    . tools/village3d/env.sh
    v3d_blender -b -P tools/village3d/build_scene.py -- --work $VILLAGE3D_SCRATCH \
        [--frames] [--closeups] [--stills 0,37,74] [--save $VILLAGE3D_SCRATCH/village.blend]

Reads (all under --work): solve/camera.json, cabins/cabins.json, terrain/terrain.npz,
terrain/pines.json, tex/*, and tools/village3d/data/annotations.json (sled, arch).

What is real geometry here:
  - the snow terrain (a heightfield from monocular depth, clearing levelled, cabin pads);
  - the three cabins (walls, gables, thick snow roofs with overhangs, ridge cap, chimney, porch and steps);
  - every painted pine (tiered cones stood on the terrain, sized to its painted silhouette) and a
    modelled fir stand behind them;
  - the stone arch and the sled.
How they are coloured: each surface shows the painting through the painting's own camera where the
painting saw that surface (it faces the camera and nothing was in front of it: a depth test against
a depth map rendered from that camera), and its own texture elsewhere (Gemini wall paintings made
from crops of the painting, the painted roof snow, pine strips unrolled from painted pines).
The ground carries the clean ground plate (textures.py). Everything is emission: the painting is
already lit, so the model shows it as painted.

Outputs under --work/render/: frames/0001.png.., stills/, closeups/, projdepth.exr.
"""

import argparse
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import cabin_geom  # noqa: E402

OUT_W, OUT_H = 1180, 820
FPS = 25
N_FRAMES = 75  # 3.0 s
HOLD = 5  # frames held on the painting's camera at the end
SNOW = (0.80, 0.83, 0.92)  # linear; the painting's open snow, for ground outside the picture
ROOF_SNOW = (0.90, 0.89, 0.93)  # linear; lit roof snow
SUN = (-0.55, -0.40, 0.73)  # the painting's warm light comes low from the left (west) and the front


# ----------------------------------------------------------------------------- helpers

def sock(node, ident, out=False):
    for s in node.outputs if out else node.inputs:
        if s.identifier == ident:
            return s
    raise KeyError(f"{node.bl_idname} has no {'output' if out else 'input'} {ident}: "
                   f"{[s.identifier for s in (node.outputs if out else node.inputs)]}")


class Graph:
    """Tiny wrapper to keep node building readable."""

    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.n = self.nt.nodes
        self.l = self.nt.links

    def node(self, kind, **props):
        nd = self.n.new(kind)
        for k, v in props.items():
            setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.l.new(a, b)

    def math(self, op, a, b=None, c=None):
        m = self.node("ShaderNodeMath", operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                self.link(v, m.inputs[i])
        return m.outputs[0]

    def vdot(self, a, const):
        m = self.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        self.link(a, m.inputs[0])
        m.inputs[1].default_value = const
        return sock(m, "Value", out=True)

    def vsub_const(self, a, const):
        m = self.node("ShaderNodeVectorMath", operation="SUBTRACT")
        self.link(a, m.inputs[0])
        m.inputs[1].default_value = const
        return m.outputs[0]

    def mix(self, fac, a, b):
        m = self.node("ShaderNodeMix", data_type="RGBA")
        for ident, v in (("Factor_Float", fac), ("A_Color", a), ("B_Color", b)):
            if isinstance(v, (int, float)):
                sock(m, ident).default_value = v
            elif isinstance(v, tuple):
                sock(m, ident).default_value = (*v, 1.0) if len(v) == 3 else v
            else:
                self.link(v, sock(m, ident))
        return sock(m, "Result_Color", out=True)

    def smooth(self, x, lo, hi):
        m = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        self.link(x, m.inputs["Value"])
        m.inputs["From Min"].default_value = lo
        m.inputs["From Max"].default_value = hi
        return m.outputs["Result"]

    def image(self, img, vec, closest=False, extension="EXTEND"):
        t = self.node("ShaderNodeTexImage")
        t.image = img
        t.extension = extension
        t.interpolation = "Closest" if closest else "Linear"
        if vec is not None:
            self.link(vec, t.inputs["Vector"])
        return t


class Projection:
    """The painting's camera: world -> painting UV, as shader nodes and in Python."""

    def __init__(self, camj):
        self.W, self.H = camj["image_size"]
        self.f = camj["focal_px"]
        c = camj["camera"]
        self.C = Vector(c["location_m"])
        p, r = math.radians(c["pitch_deg"]), math.radians(c["roll_deg"])
        fwd = Vector((0.0, math.cos(p), -math.sin(p)))
        right = Vector((1.0, 0.0, 0.0))
        down = fwd.cross(right)
        R = Matrix((right, down, fwd))
        cr, sr = math.cos(r), math.sin(r)
        self.R = Matrix(((cr, -sr, 0), (sr, cr, 0), (0, 0, 1))) @ R  # rows: right, down, forward

    def uv(self, P):
        X = self.R @ (Vector(P) - self.C)
        return (0.5 + self.f * X.x / (X.z * self.W), 0.5 - self.f * X.y / (X.z * self.H)), X.z

    def camera_matrix(self):
        right, down, fwd = self.R[0], self.R[1], self.R[2]
        m = Matrix((right, -down, -fwd)).transposed().to_4x4()
        m.translation = self.C
        return m

    def nodes(self, g):
        """Returns sockets: uv (vector), inside (0..1), facing (dot N toward the camera), zc (metres)."""
        geo = g.node("ShaderNodeNewGeometry")
        X = g.vsub_const(geo.outputs["Position"], tuple(self.C))
        xc = g.vdot(X, tuple(self.R[0]))
        yc = g.vdot(X, tuple(self.R[1]))
        zc = g.vdot(X, tuple(self.R[2]))
        u = g.math("MULTIPLY_ADD", g.math("DIVIDE", xc, zc), self.f / self.W, 0.5)
        v = g.math("MULTIPLY_ADD", g.math("DIVIDE", yc, zc), -self.f / self.H, 0.5)
        comb = g.node("ShaderNodeCombineXYZ")
        g.link(u, comb.inputs[0])
        g.link(v, comb.inputs[1])
        # inside the picture, with a 1.5 px soft edge
        eu = g.math("MINIMUM", u, g.math("SUBTRACT", 1.0, u))
        ev = g.math("MINIMUM", v, g.math("SUBTRACT", 1.0, v))
        edge_px = g.math("MINIMUM", g.math("MULTIPLY", eu, self.W), g.math("MULTIPLY", ev, self.H))  # < 0 outside
        g.edge_px = edge_px
        inside = g.smooth(edge_px, 0.0, 1.5)
        # facing: normal . direction to the camera
        tocam = g.node("ShaderNodeVectorMath", operation="SUBTRACT")
        tocam.inputs[0].default_value = tuple(self.C)
        g.link(geo.outputs["Position"], tocam.inputs[1])
        nrm = g.node("ShaderNodeVectorMath", operation="NORMALIZE")
        g.link(tocam.outputs[0], nrm.inputs[0])
        dot = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        g.link(geo.outputs["Normal"], dot.inputs[0])
        g.link(nrm.outputs[0], dot.inputs[1])
        return comb.outputs[0], inside, sock(dot, "Value", out=True), zc


# ----------------------------------------------------------------------------- materials

class Materials:
    def __init__(self, proj, tex_dir, depth_img):
        self.proj = proj
        self.tex = tex_dir
        self.depth_img = depth_img
        self.cache = {}
        self.all = []

    def img(self, name, noncolor=False):
        key = (name, noncolor)
        if key not in self.cache:
            im = bpy.data.images.load(os.path.join(self.tex, name))
            if noncolor:
                im.colorspace_settings.name = "Non-Color"
            self.cache[key] = im
        return self.cache[key]

    def _finish(self, g, color, zc):
        """Emission output, plus the depth mode used to render the projection depth map."""
        emit = g.node("ShaderNodeEmission")
        mode = g.node("ShaderNodeValue", name="MODE", label="MODE")
        mode.outputs[0].default_value = 0.0
        zcol = g.node("ShaderNodeCombineXYZ")
        for i in range(3):
            g.link(zc, zcol.inputs[i])
        col = g.mix(mode.outputs[0], color, zcol.outputs[0])
        g.link(col, emit.inputs["Color"])
        out = g.node("ShaderNodeOutputMaterial")
        g.link(emit.outputs[0], out.inputs["Surface"])

    def painted(self, name, fallback, treemask=False, facing_lo=0.06, facing_hi=0.22, stretch_guard=True, depth_slack=0.0):
        """The painting where the painting saw this surface, `fallback(g)` elsewhere."""
        m = bpy.data.materials.new(name)
        g = Graph(m)
        uv, inside, facing, zc = self.proj.nodes(g)
        paint = g.image(self.img("painting.png"), uv)
        w = g.math("MULTIPLY", g.smooth(facing, facing_lo, facing_hi), inside)
        if self.depth_img is not None:
            d = g.image(self.depth_img, uv, closest=True)
            sep = g.node("ShaderNodeSeparateColor")
            g.link(d.outputs["Color"], sep.inputs[0])
            # seen if this point is no further than what the painting's camera saw there (tolerance grows with distance)
            gap = g.math("SUBTRACT", zc, sep.outputs[0])
            tol = g.math("MULTIPLY_ADD", zc, 0.0035, 0.12 + depth_slack)
            seen = g.math("SUBTRACT", 1.0, g.smooth(g.math("SUBTRACT", gap, tol), 0.0, 0.25))
            w = g.math("MULTIPLY", w, seen)
        if stretch_guard and not NO_GUARD:
            # Where the camera now sees a face much more squarely than the painting did, the painted
            # pixels would stretch: hand over to the face's own texture. At the painting's camera the
            # ratio is 1, so the last frame is unchanged.
            geo = g.node("ShaderNodeNewGeometry")
            dn = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
            g.link(geo.outputs["Normal"], dn.inputs[0])
            g.link(geo.outputs["Incoming"], dn.inputs[1])
            ratio = g.math("DIVIDE", sock(dn, "Value", out=True), g.math("MAXIMUM", facing, 0.03))
            w = g.math("MULTIPLY", w, g.math("SUBTRACT", 1.0, g.smooth(ratio, 1.45, 2.1)))
        if treemask:
            tm = g.image(self.img("treemask.png", noncolor=True), uv)
            w = g.math("MULTIPLY", w, g.smooth(tm.outputs["Color"], 0.15, 0.6))
        own = fallback(g)
        self._finish(g, g.mix(w, own, paint.outputs["Color"]), zc)
        self.all.append(m)
        return m

    @staticmethod
    def shaded(g, color_socket, ambient=0.62, gain=0.45):
        """Light a flat fallback texture the way the painting is lit, so unseen faces still model the form."""
        geo = g.node("ShaderNodeNewGeometry")
        dot = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        g.link(geo.outputs["Normal"], dot.inputs[0])
        dot.inputs[1].default_value = Vector(SUN).normalized()
        lam = g.math("MAXIMUM", sock(dot, "Value", out=True), 0.0)
        k = g.math("MULTIPLY_ADD", lam, gain, ambient)
        sc = g.node("ShaderNodeVectorMath", operation="SCALE")
        g.link(color_socket, sc.inputs[0])
        g.link(k, sc.inputs["Scale"])
        return sc.outputs[0]

    def texture_fallback(self, image_name, uv_map="UVMap", extension="EXTEND", shade=True):
        def fb(g):
            uvn = g.node("ShaderNodeUVMap", uv_map=uv_map)
            col = g.image(self.img(image_name), uvn.outputs["UV"], extension=extension).outputs["Color"]
            return self.shaded(g, col) if shade else col
        return fb

    def color_fallback(self, rgb, shade=True, ambient=0.62, gain=0.45):
        def fb(g):
            c = g.node("ShaderNodeRGB")
            c.outputs[0].default_value = (*rgb, 1.0)
            return self.shaded(g, c.outputs[0], ambient, gain) if shade else c.outputs[0]
        return fb

    def ground(self, image_name):
        m = bpy.data.materials.new("ground")
        g = Graph(m)
        uv, inside, facing, zc = self.proj.nodes(g)
        # Just past the picture's edges the ground plate is mirrored (snow drifts carry on with no seam),
        # fading to plain shaded snow further out.
        t = g.image(self.img(image_name), uv, extension="MIRROR")
        inside = g.smooth(g.edge_px, -170.0, -25.0)
        geo = g.node("ShaderNodeNewGeometry")
        sun = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        g.link(geo.outputs["Normal"], sun.inputs[0])
        sun.inputs[1].default_value = (-0.45, -0.35, 0.82)
        shade = g.math("MULTIPLY_ADD", sock(sun, "Value", out=True), 0.25, 0.78)
        snow = g.node("ShaderNodeRGB")
        snow.outputs[0].default_value = (*SNOW, 1.0)
        sh = g.node("ShaderNodeVectorMath", operation="SCALE")
        g.link(snow.outputs[0], sh.inputs[0])
        g.link(shade, sh.inputs["Scale"])
        self._finish(g, g.mix(inside, sh.outputs[0], t.outputs["Color"]), zc)
        self.all.append(m)
        return m

    def set_mode(self, depth):
        for m in self.all:
            nd = m.node_tree.nodes.get("MODE")
            if nd:
                nd.outputs[0].default_value = 1.0 if depth else 0.0


# ----------------------------------------------------------------------------- geometry

def mesh_object(name, verts, faces, coll, uvs=None, mat_idx=None, recalc=False, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    if uvs:
        for layer_name, per_loop in uvs.items():
            uvl = me.uv_layers.new(name=layer_name)
            for li, uv in enumerate(per_loop(me)):
                uvl.data[li].uv = uv
    if mat_idx is not None:
        for i, p in enumerate(me.polygons):
            p.material_index = mat_idx[i]
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def build_terrain(work, mats, coll):
    t = np.load(os.path.join(work, "terrain", "terrain.npz"))
    z, x0, y0, cell = t["z"], float(t["x0"]), float(t["y0"]), float(t["cell"])
    step = 2  # 0.5 m mesh; the heightfield is smooth
    zz = z[::step, ::step]
    ny, nx = zz.shape
    xs = x0 + (np.arange(nx) * step + 0.5) * cell
    ys = y0 + (np.arange(ny) * step + 0.5) * cell
    X, Y = np.meshgrid(xs, ys)
    verts = np.stack([X, Y, zz], -1).reshape(-1, 3)
    idx = np.arange(nx * ny).reshape(ny, nx)
    a, b, c, d = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
    faces = np.stack([a, b, c, d], 1)
    me = bpy.data.meshes.new("terrain")
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    me.loops.add(len(faces) * 4)
    me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, len(faces) * 4, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    ob = bpy.data.objects.new("terrain", me)
    coll.objects.link(ob)
    ob.data.materials.append(mats.ground("ground2x.png"))
    # A wide snow skirt below the edges, for anything the camera sees past the heightfield.
    sk = mesh_object("snow_skirt", [(-260, -120, -0.4), (300, -120, -0.4), (300, 380, -0.4), (-260, 380, -0.4)], [(0, 1, 2, 3)], coll)
    sk.data.materials.append(ob.data.materials[0])

    def zf(x, y):
        fx = np.clip((x - x0) / cell - 0.5, 0, z.shape[1] - 1.001)
        fy = np.clip((y - y0) / cell - 0.5, 0, z.shape[0] - 1.001)
        i, j = int(fy), int(fx)
        ty, tx = fy - i, fx - j
        return float(z[i, j] * (1 - tx) * (1 - ty) + z[i, j + 1] * tx * (1 - ty) + z[i + 1, j] * (1 - tx) * ty + z[i + 1, j + 1] * tx * ty)
    return ob, zf


WALL_FACES = {"wall_front": "front", "gable_front": "front", "wall_back": "back", "gable_back": "back",
              "wall_left": "side", "wall_right": "side"}


def build_cabin(name, p, mats, coll):
    slots = ["side", "back", "roof", "wood", "stone", "front"]
    side_tex, back_tex = f"{name}-side.png", f"{name}-back.png"
    front_tex = f"{name}-front.png" if os.path.exists(os.path.join(mats.tex, f"{name}-front.png")) else back_tex
    # Walls ignore their own roof in the depth test (depth_slack): the painting shows each wall under
    # its eave, so a fitted snow slab a metre in front of the wall must not hide it.
    m_front = mats.painted(f"{name}_front", mats.texture_fallback(front_tex), depth_slack=1.8)
    m_side = mats.painted(f"{name}_side", mats.texture_fallback(side_tex), depth_slack=1.8)
    m_back = mats.painted(f"{name}_back", mats.texture_fallback(back_tex), depth_slack=1.8)
    m_roof = mats.painted(f"{name}_roof", mats.texture_fallback("roof-snow.png", extension="MIRROR"), facing_lo=0.0, facing_hi=0.12)
    m_wood = mats.painted(f"{name}_wood", mats.color_fallback((0.22, 0.10, 0.04)))
    m_stone = mats.painted(f"{name}_stone", mats.color_fallback((0.42, 0.38, 0.34)))
    verts, faces, mat_idx, face_uv = [], [], [], []
    a, b, h, hr, ru = p["a"], p["b"], p["h"], p["hr"], p.get("ru", 0.0)
    for part, pv, pf, kind in cabin_geom.parts(p):
        base = len(verts)
        verts += [cabin_geom.to_world(p, v) for v in pv]
        for f in pf:
            faces.append([base + i for i in f])
            if kind == "wall":
                slot = WALL_FACES.get(part, "side") if part in WALL_FACES else "wood"
            elif kind == "roof":
                slot = "roof"
            elif kind == "chimney":
                slot = "stone"
            else:
                slot = "wood"
            mat_idx.append(slots.index(slot))
            # UVs in the cabin's local frame
            uvs = []
            for i in f:
                u, v, z = pv[i]
                if part.startswith(("wall_front", "wall_back", "gable")):
                    uu = (u + a) / (2 * a)
                    if part.endswith("back"):
                        uu = 1 - uu  # seen from behind, the back wall's left is the cabin's right
                    uvs.append((uu, (z + 0.0) / (h + hr)))
                elif part.startswith("wall_"):
                    uu = (v + b) / (2 * b)
                    if part == "wall_left":
                        uu = 1 - uu
                    uvs.append((uu, z / h))
                elif kind == "roof":
                    uvs.append((v / 6.0, abs(u - ru) * 1.3 / 6.0))  # along the ridge, down the slope
                else:
                    uvs.append(((u + v) / 1.5, z / 1.5))
            face_uv.append(uvs)
    me = bpy.data.meshes.new(f"cabin_{name}")
    me.from_pydata(verts, [], faces)
    me.update()
    uvl = me.uv_layers.new(name="UVMap")
    for fi, poly in enumerate(me.polygons):
        poly.material_index = mat_idx[fi]
        for k, li in enumerate(poly.loop_indices):
            uvl.data[li].uv = face_uv[fi][k]
    # roof slabs and boxes are closed: fix their normals outward (walls are open and already outward)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    closed = [f for f in bm.faces if mat_idx[f.index] in (slots.index("roof"), slots.index("wood"), slots.index("stone"))]
    bmesh.ops.recalc_face_normals(bm, faces=closed)
    # Snow is soft: round the roof slabs' edges (roof only; the walls stay crisp).
    roof_i = slots.index("roof")
    edges = [e for e in bm.edges if e.link_faces and all(f.material_index == roof_i for f in e.link_faces)]
    bmesh.ops.bevel(bm, geom=edges, offset=min(0.4, p["st"] * 0.5), offset_type="OFFSET", segments=4, profile=0.75,
                    affect="EDGES", clamp_overlap=True, material=roof_i)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = poly.material_index == roof_i
    ob = bpy.data.objects.new(f"cabin_{name}", me)
    coll.objects.link(ob)
    for m in (m_side, m_back, m_roof, m_wood, m_stone, m_front):
        ob.data.materials.append(m)
    return ob


def pine_mesh(variant):
    """Unit pine (height 1, radius 1 at the lowest tier): trunk plus tiered drooping cones."""
    tiers = (4, 5, 6)[variant % 3]
    seg = 20
    verts, faces, uvs = [], [], []

    def ring(z, r, droop=0.0):
        start = len(verts)
        for k in range(seg + 1):  # seam duplicated for the UV wrap
            ang = 2 * math.pi * k / seg
            verts.append((r * math.cos(ang), r * math.sin(ang), z - droop))
            uvs.append((k / seg, z - droop))
        return start

    # trunk
    t0 = ring(-0.3, 0.07)
    t1 = ring(0.16, 0.07)
    for k in range(seg):
        faces.append((t0 + k, t0 + k + 1, t1 + k + 1, t1 + k))
    span = 0.86 / tiers
    for i in range(tiers):
        zb = 0.12 + i * span
        zt = min(1.0, zb + span * 1.85)
        rb = 1.0 - 0.78 * i / tiers
        under = ring(zb + 0.05, rb * 0.25)
        rim = ring(zb, rb, droop=0.025)
        tip = len(verts)
        for k in range(seg + 1):
            verts.append((0.0, 0.0, zt))
            uvs.append(((k + 0.5) / seg, zt))
        for k in range(seg):
            faces.append((rim + k, rim + k + 1, tip + k))
            faces.append((under + k + 1, under + k, rim + k, rim + k + 1)[::-1])
    return verts, faces, uvs


def build_pines(work, mats, coll):
    data = json.load(open(os.path.join(work, "terrain", "pines.json")))
    meshes = {}
    for v in range(3):
        verts, faces, uvs = pine_mesh(v)
        me = bpy.data.meshes.new(f"pine_v{v}")
        me.from_pydata(verts, [], faces)
        me.update()
        uvl = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li in poly.loop_indices:
                uvl.data[li].uv = uvs[me.loops[li].vertex_index]
        for p in me.polygons:
            p.use_smooth = True
        meshes[v] = me
    m_fir = [mats.painted(f"fir_{i}", mats.texture_fallback(f"fir-{i}.png", extension="REPEAT"), treemask=True) for i in range(3)]
    m_snowy = [mats.painted(f"snowy_{i}", mats.texture_fallback(f"snowy-{i}.png", extension="REPEAT")) for i in range(2)]
    obs = []
    for gi, t in enumerate(data["painted"] + data["stand"]):
        v = t["variant"]
        me = meshes[v]
        if not me.materials:
            me.materials.append(m_fir[0])  # one slot on the shared mesh; each object sets its own below
        ob = bpy.data.objects.new(f"pine_{t['group']}_{gi:03d}", me)
        ob.location = t["base"]
        ob.scale = (t["radius"], t["radius"], t["height"])
        ob.rotation_euler = (0, 0, math.radians(t["spin"]))
        coll.objects.link(ob)
        mat = m_snowy[gi % 2] if t["kind"] == "snowy" else m_fir[(gi + v) % 3]
        ob.material_slots[0].link = "OBJECT"
        ob.material_slots[0].material = mat
        obs.append(ob)
    return obs


def ray_hit(proj, zf, px):
    """Where the painting's ray through pixel px meets the terrain."""
    u = (px[0] - proj.W / 2) / proj.f
    v = (px[1] - proj.H / 2) / proj.f
    d = (proj.R.transposed() @ Vector((u, v, 1.0))).normalized()
    t = 20.0
    while t < 400:
        P = proj.C + d * t
        if P.z < zf(P.x, P.y):
            return P
        t += 0.02
    return proj.C + d * 400


def build_arch(ann, proj, zf, mats, coll):
    ar = ann["arch"]
    A, B = ray_hit(proj, zf, ar["left_foot"]), ray_hit(proj, zf, ar["right_foot"])
    mid = (A + B) / 2
    # height: the arch top over the mid-point lands on the painted top
    lo, hi = 0.5, 20.0
    for _ in range(50):
        hh = (lo + hi) / 2
        (u, v), _ = proj.uv(mid + Vector((0, 0, hh)))
        py = (0.5 - v) * proj.H
        lo, hi = (hh, hi) if py > ar["top"][1] else (lo, hh)
    top = (lo + hi) / 2
    span = (B - A).length / 2
    axis = (B - A).normalized()
    nrm = Vector((-axis.y, axis.x, 0))
    thick, depth = 0.55, 0.7
    verts, faces = [], []
    n = 11
    for k in range(n):
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
        gap = 0.04
        quads = []
        for (ang, rr) in ((a0 + gap, span), (a1 - gap, span), (a1 - gap, span - thick), (a0 + gap, span - thick)):
            ry = (top - 0.25) / span
            quads.append(mid + axis * (-math.cos(ang) * rr) + Vector((0, 0, math.sin(ang) * rr * ry)))
        base = len(verts)
        for q in quads:
            verts.append(q - nrm * depth / 2)
        for q in quads:
            verts.append(q + nrm * depth / 2)
        faces += [(base + 0, base + 1, base + 2, base + 3), (base + 4, base + 7, base + 6, base + 5),
                  (base + 0, base + 4, base + 5, base + 1), (base + 1, base + 5, base + 6, base + 2),
                  (base + 2, base + 6, base + 7, base + 3), (base + 3, base + 7, base + 4, base + 0)]
    # feet sink into the snow
    for i, vv in enumerate(verts):
        if vv.z - mid.z < 0.3:
            verts[i] = Vector((vv.x, vv.y, vv.z - 0.5))
    ob = mesh_object("arch", verts, faces, coll, recalc=True)
    ob.data.materials.append(mats.painted("arch_stone", mats.color_fallback((0.36, 0.33, 0.31))))
    # snow cap on the arch top
    return ob


def build_sled(ann, proj, zf, mats, coll):
    pts = [ray_hit(proj, zf, c) for c in ann["sled"]["corners"]]
    c = sum(pts, Vector()) / 4
    ax = (pts[1] - pts[0] + pts[2] - pts[3]) / 2
    ay = (pts[3] - pts[0] + pts[2] - pts[1]) / 2
    L, Wd = ax.length, ay.length
    ax, ay = ax.normalized(), ay.normalized()
    up = Vector((0, 0, 1))
    verts, faces = [], []

    def box(cu, cv, cz, hu, hv, hz):
        base = len(verts)
        for dz in (-hz, hz):
            for du, dv in ((-hu, -hv), (hu, -hv), (hu, hv), (-hu, hv)):
                verts.append(c + ax * (cu + du) + ay * (cv + dv) + up * (cz + dz))
        faces.extend([(base + 4, base + 5, base + 6, base + 7), (base + 0, base + 1, base + 5, base + 4), (base + 1, base + 2, base + 6, base + 5),
                      (base + 2, base + 3, base + 7, base + 6), (base + 3, base + 0, base + 4, base + 7), (base, base + 3, base + 2, base + 1)])
    for i in range(4):  # seat slats
        box(0, -Wd / 2 + Wd * (i + 0.5) / 4, 0.42, L / 2, Wd / 9, 0.04)
    for s in (-1, 1):  # runners
        box(0, s * Wd * 0.42, 0.18, L / 2 * 1.05, 0.05, 0.2)
    box(L / 2 * 0.95, 0, 0.6, 0.05, Wd / 2, 0.2)  # back rest
    ob = mesh_object("sled", verts, faces, coll, recalc=True)
    ob.data.materials.append(mats.painted("sled_wood", mats.color_fallback((0.35, 0.17, 0.06))))
    return ob


# ----------------------------------------------------------------------------- camera

def look_rot(loc, target, roll_deg):
    d = (target - loc).normalized()
    q = d.to_track_quat("-Z", "Y")
    m = q.to_matrix()
    if abs(roll_deg) > 1e-6:
        m = m @ Matrix.Rotation(math.radians(roll_deg), 3, "Z")
    return m


def smootherstep(t):
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def move_poses(proj, camj, n_frames, hold, start):
    """A slow orbit and descent around the clearing, from the south-west, ending on the painting's camera."""
    end_m = proj.camera_matrix()
    C = proj.C
    fwd = proj.R[2]
    t_hit = -C.z / fwd.z
    target_end = C + fwd * t_hit
    off = C - target_end
    d_end = off.length
    pitch_end = math.degrees(math.asin(off.z / d_end))
    az_end = math.degrees(math.atan2(-off.x, -off.y))  # 0 = camera due south of the target
    cl = camj["clearing_m"]["center"]
    target_start = Vector((cl[0] + start["target_dx"], cl[1] + start["target_dy"], 0.0))
    fov_end = math.degrees(2 * math.atan(proj.H / 2 / proj.f))
    roll_end = camj["camera"]["roll_deg"]
    poses = []
    move = n_frames - hold
    for i in range(n_frames):
        s = smootherstep(i / (move - 1)) if i < move else 1.0
        az = start["az"] + (az_end - start["az"]) * s
        pitch = start["pitch"] + (pitch_end - start["pitch"]) * s
        dist = start["dist"] + (d_end - start["dist"]) * s
        fov = start["fov"] + (fov_end - start["fov"]) * s
        tgt = target_start.lerp(target_end, s)
        a, p = math.radians(az), math.radians(pitch)
        loc = tgt + Vector((-math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p))) * dist
        if i >= move - 1:
            poses.append((end_m, fov_end))
            continue
        rot = look_rot(loc, tgt, roll_end * s)
        m = rot.to_4x4()
        m.translation = loc
        poses.append((m, fov))
    return poses


def set_cam(cam, matrix, fov_v):
    cam.matrix_world = matrix
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 24.0
    cam.data.lens = 12.0 / math.tan(math.radians(fov_v) / 2)


# ----------------------------------------------------------------------------- main

def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--work", required=True)
    p.add_argument("--annotations", default=os.path.join(HERE, "data", "annotations.json"))
    p.add_argument("--frames", action="store_true", help="render the 3 s move")
    p.add_argument("--stills", default="", help="comma list of frame indices (0-based) to render as stills")
    p.add_argument("--closeups", action="store_true")
    p.add_argument("--save")
    p.add_argument("--samples", type=int, default=16)
    p.add_argument("--no-depth-test", action="store_true", help="debug: project the painting without the visibility test")
    p.add_argument("--no-stretch-guard", action="store_true", help="debug: project the painting even where it would stretch")
    p.add_argument("--start", default="az=40,pitch=56,dist=112,fov=15.5,target_dx=-2,target_dy=4",
                   help="the move's first pose: azimuth from due south (deg, + = west), pitch, distance (m), vertical FOV, target offset (m)")
    return p.parse_args(argv)


NO_GUARD = False


def main():
    global NO_GUARD
    a = args()
    NO_GUARD = a.no_stretch_guard
    work = a.work
    out = os.path.join(work, "render")
    os.makedirs(out, exist_ok=True)
    camj = json.load(open(os.path.join(work, "solve", "camera.json")))
    ann = json.load(open(a.annotations))
    cabins = json.load(open(os.path.join(work, "cabins", "cabins.json")))
    proj = Projection(camj)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = a.samples
    scene.render.fps = FPS
    scene.render.resolution_x, scene.render.resolution_y = OUT_W, OUT_H
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.film_transparent = False
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.75, 0.80, 0.90, 1.0)

    coll = bpy.data.collections.new("village")
    scene.collection.children.link(coll)
    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.clip_start, cam.data.clip_end = 1.0, 2000.0
    fov_paint = math.degrees(2 * math.atan(proj.H / 2 / proj.f))

    depth_path = os.path.join(out, "projdepth.exr")
    # Pass 1: build without the depth test, render the projection depth from the painting's camera.
    mats = Materials(proj, os.path.join(work, "tex"), None)
    terrain, zf = build_terrain(work, mats, coll)
    for n, p in cabins.items():
        build_cabin(n, p, mats, coll)
    build_pines(work, mats, coll)
    build_arch(ann, proj, zf, mats, coll)
    build_sled(ann, proj, zf, mats, coll)
    set_cam(cam, proj.camera_matrix(), fov_paint)
    mats.set_mode(depth=True)
    scene.render.resolution_x, scene.render.resolution_y = proj.W * 2, proj.H * 2
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.image_settings.exr_codec = "ZIP"
    scene.render.filepath = depth_path
    scene.eevee.taa_render_samples = 1
    scene.render.filter_size = 0.0
    bpy.ops.render.render(write_still=True)
    print("projection depth ->", depth_path)

    # Pass 2: rebuild every material with the depth test.
    depth_img = bpy.data.images.load(depth_path)
    depth_img.colorspace_settings.name = "Non-Color"
    for ob in list(coll.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    mats = Materials(proj, os.path.join(work, "tex"), None if a.no_depth_test else depth_img)
    terrain, zf = build_terrain(work, mats, coll)
    for n, p in cabins.items():
        build_cabin(n, p, mats, coll)
    build_pines(work, mats, coll)
    build_arch(ann, proj, zf, mats, coll)
    build_sled(ann, proj, zf, mats, coll)
    mats.set_mode(depth=False)
    scene.render.resolution_x, scene.render.resolution_y = OUT_W, OUT_H
    scene.render.filter_size = 1.2
    scene.eevee.taa_render_samples = a.samples
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"

    start = {k: float(v) for k, v in (kv.split("=") for kv in a.start.split(","))}
    poses = move_poses(proj, camj, N_FRAMES, HOLD, start)
    scene.frame_start, scene.frame_end = 1, N_FRAMES
    for i, (m, fov) in enumerate(poses):
        scene.frame_set(i + 1)
        set_cam(cam, m, fov)
        cam.keyframe_insert("location")
        cam.keyframe_insert("rotation_euler")
        cam.data.keyframe_insert("lens")
    # Euler keys: unwrap so no frame flips by 360°
    for fc in cam.animation_data.action.fcurves if hasattr(cam.animation_data.action, "fcurves") else []:
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"

    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=a.save)

    def render_pose(m, fov, path):
        set_cam(cam, m, fov)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)

    if a.stills:
        cam.animation_data_clear()
        cam.data.animation_data_clear()
        for s in a.stills.split(","):
            i = int(s)
            render_pose(*poses[i], os.path.join(out, "stills", f"f{i:03d}.png"))
    if a.frames:
        cam.animation_data_clear()
        cam.data.animation_data_clear()
        os.makedirs(os.path.join(out, "frames"), exist_ok=True)
        for i, (m, fov) in enumerate(poses):
            render_pose(m, fov, os.path.join(out, "frames", f"{i + 1:04d}.png"))
    if a.closeups:
        cam.animation_data_clear()
        cam.data.animation_data_clear()
        os.makedirs(os.path.join(out, "closeups"), exist_ok=True)
        for n, p in cabins.items():
            ctr = Vector((p["center"][0], p["center"][1], p["base_z"] + p["h"] * 0.7))
            # angle 0 = from the painting's camera; then 55° round to the west and the back (180°)
            off0 = proj.C - ctr
            az0 = math.atan2(off0.x, off0.y)
            for tag, daz, pitch in (("painting-side", 0.0, 32.0), ("west", -55.0, 24.0), ("back", 180.0, 28.0)):
                az = az0 + math.radians(daz)
                dist = 24.0
                loc = ctr + Vector((math.sin(az) * math.cos(math.radians(pitch)), math.cos(az) * math.cos(math.radians(pitch)), math.sin(math.radians(pitch)))) * dist
                m = look_rot(loc, ctr, 0.0).to_4x4()
                m.translation = loc
                render_pose(m, 26.0, os.path.join(out, "closeups", f"{n}-{tag}.png"))
    print("done")


main()
