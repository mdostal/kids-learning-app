"""
Blender: turn the built village scene into a game-ready kit, art/3d/village/village.glb (story gpu3d-10).

    . tools/village3d/env.sh
    # 1. a build with no view-dependent blending (a static model can only hold one look)
    v3d_blender -b -P tools/village3d/build_scene.py -- --work $VILLAGE3D_SCRATCH \
        --no-stretch-guard --save $VILLAGE3D_SCRATCH/village-bake.blend
    # 2. bake and export
    v3d_blender -b $VILLAGE3D_SCRATCH/village-bake.blend -P tools/village3d/export_kit.py -- \
        --work $VILLAGE3D_SCRATCH --out art/3d/village/village.glb

What the kit holds (all unlit, since the painting is already lit):
  - terrain: the heightfield with UVs projected from the painting's camera onto the clean ground plate
    (mirrored just past the picture's edges and faded to snow, like the render);
  - cabin_center / cabin_right / cabin_left, arch, sled: each one's look (the painting where the
    painting saw it, the Gemini wall paintings and roof snow elsewhere) baked by Cycles into its own atlas;
  - pine_*: every painted pine and the fir stand as instances of a few shared meshes with the pine
    strip textures (the pines are not baked one by one, so they don't carry the painting's exact pixels);
  - painting_camera: the solved camera, so the game can line the model up with the painting.
Textures are WebP. The exporter's output is then packed with gltfpack (meshopt) when it is available.
"""

import argparse
import json
import math
import os
import shutil
import subprocess
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--work", required=True)
    p.add_argument("--out", required=True, help="the .glb to write")
    p.add_argument("--cabin-px", type=int, default=2048)
    p.add_argument("--prop-px", type=int, default=512)
    p.add_argument("--samples", type=int, default=4)
    p.add_argument("--webp-quality", type=int, default=88)
    p.add_argument("--no-pack", action="store_true", help="skip gltfpack")
    return p.parse_args(argv)


def unlit_material(name, image, uv_map, extension="EXTEND"):
    """Image -> Background shader -> output: the glTF exporter writes this as KHR_materials_unlit."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = uv_map
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = extension
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(uvn.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return m


def only_select(ob):
    for o in bpy.context.scene.objects:
        if o is not None:
            o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def bake_object(ob, px, tex_dir):
    """Bake the object's emission (its full look) into a fresh atlas on a new 'bake' UV map."""
    me = ob.data
    uv = me.uv_layers.new(name="bake")
    me.uv_layers.active = uv
    only_select(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new(f"{ob.name}_baked", px, px, alpha=False)
    added = []
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img
        nt.nodes.active = n
        added.append((nt, n))
    bpy.ops.object.bake(type="EMIT", margin=8, margin_type="EXTEND", use_clear=True)
    for nt, n in added:
        nt.nodes.remove(n)
    path = os.path.join(tex_dir, f"{ob.name}.png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    mat = unlit_material(f"{ob.name}_baked", img, "bake")
    me.materials.clear()
    me.materials.append(mat)
    for poly in me.polygons:
        poly.material_index = 0
    for layer in [l for l in me.uv_layers if l.name != "bake"]:
        me.uv_layers.remove(layer)
    print(f"baked {ob.name}: {px}x{px} -> {path}")
    return path


def cam_rot(camj):
    """The painting camera's rotation (rows: right, down, forward) and centre, as in build_scene.Projection."""
    c = camj["camera"]
    p, r = math.radians(c["pitch_deg"]), math.radians(c["roll_deg"])
    fwd = np.array([0.0, math.cos(p), -math.sin(p)])
    right = np.array([1.0, 0.0, 0.0])
    down = np.cross(fwd, right)
    cr, sr = math.cos(r), math.sin(r)
    R = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]]) @ np.stack([right, down, fwd])
    return R, np.array(c["location_m"])


def painting_camera(cam, camj):
    from mathutils import Matrix
    R, C = cam_rot(camj)
    m = Matrix([list(R[0]), list(-R[1]), list(-R[2])]).transposed().to_4x4()
    m.translation = C
    cam.matrix_world = m
    W, H = camj["image_size"]
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 24.0
    cam.data.lens = 12.0 * 2 * camj["focal_px"] / H  # vertical FOV of the painting


# The render's ground shader (build_scene.Materials.ground) mirrors the plate just past the picture's
# edges and fades to plain snow between 25 and 170 painting px out. A static texture can't do that in a
# shader, so the fade is baked into a padded copy of the plate and the sampler clamps beyond it.
FADE_IN_PX, FADE_OUT_PX = 25.0, 170.0
GROUND_SNOW_SRGB = (0.900, 0.915, 0.955)  # build_scene SNOW lit by its ground sun on flat snow, as sRGB


def padded_ground(path, paint_w, bake_dir):
    """Returns (image, pad in painting px). The plate may be a multiple of the painting's size (ground2x)."""
    src = bpy.data.images.load(path, check_existing=True)
    w, h = src.size
    k = w / paint_w
    pad = int(math.ceil(FADE_OUT_PX * k)) + 4
    px = np.zeros(w * h * 4, np.float32)
    src.pixels.foreach_get(px)
    arr = np.pad(px.reshape(h, w, 4), ((pad, pad), (pad, pad), (0, 0)), mode="symmetric")
    hh, ww = arr.shape[:2]
    ys, xs = np.mgrid[0:hh, 0:ww].astype(np.float32)
    # signed distance to the picture's edge in painting px (< 0 outside)
    edge = np.minimum(np.minimum(xs - pad, (w - 1 + pad) - xs), np.minimum(ys - pad, (h - 1 + pad) - ys)) / k
    t = np.clip((edge + FADE_OUT_PX) / (FADE_OUT_PX - FADE_IN_PX), 0.0, 1.0)
    wgt = (t * t * (3 - 2 * t))[..., None]
    snow = np.array([*GROUND_SNOW_SRGB, 1.0], np.float32)
    arr = arr * wgt + snow * (1 - wgt)
    img = bpy.data.images.new("ground", ww, hh, alpha=False)
    img.pixels.foreach_set(arr.astype(np.float32).ravel())
    img.filepath_raw = os.path.join(bake_dir, "ground.png")
    img.file_format = "PNG"
    img.save()
    return img, pad / k


def project_terrain(ob, camj, ground_path, bake_dir):
    """Per-vertex UVs from the painting's camera (triangles are 0.5 m at 60+ m: affine error is sub-pixel)."""
    W, H = camj["image_size"]
    f = camj["focal_px"]
    R, C = cam_rot(camj)
    img, pad = padded_ground(ground_path, W, bake_dir)
    me = ob.data
    co = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    X = (co.reshape(-1, 3) - C) @ R.T
    u = 0.5 + f * X[:, 0] / (X[:, 2] * W)
    v = 0.5 - f * X[:, 1] / (X[:, 2] * H)
    u = (u * W + pad) / (W + 2 * pad)  # into the padded plate
    v = (v * H + pad) / (H + 2 * pad)
    vi = np.zeros(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", vi)
    for l in list(me.uv_layers):
        me.uv_layers.remove(l)
    uvl = me.uv_layers.new(name="proj")
    uvl.data.foreach_set("uv", np.stack([u[vi], v[vi]], 1).astype(np.float32).ravel())
    me.materials.clear()
    me.materials.append(unlit_material("ground", img, "proj", extension="EXTEND"))


def pine_kit():
    """One data-linked mesh per (shape, strip texture) pair; every pine becomes an instance of one."""
    pines = [o for o in bpy.data.objects if o.name.startswith("pine_")]
    combos, mats = {}, {}
    for ob in pines:
        src = ob.material_slots[0].material
        tex_name = src.name  # fir_0..2 / snowy_0..1; the strip image is the fallback's texture
        key = (ob.data.name, tex_name)
        if key not in combos:
            if tex_name not in mats:
                strip = bpy.data.images.load(os.path.join(TEX, tex_name.replace("_", "-") + ".png"), check_existing=True)
                mats[tex_name] = unlit_material(f"pine_{tex_name}", strip, "UVMap", extension="REPEAT")
            me = ob.data.copy()
            me.name = f"pine_{ob.data.name.split('_')[-1]}_{tex_name}"
            me.materials.clear()
            me.materials.append(mats[tex_name])
            combos[key] = me
        ob.material_slots[0].link = "DATA"
        ob.data = combos[key]
        ob.material_slots[0].link = "DATA"
    return len(pines), len(combos)


def main():
    global TEX
    a = args()
    TEX = os.path.join(a.work, "tex")
    out = os.path.abspath(a.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bake_dir = os.path.join(a.work, "export", "bake")
    os.makedirs(bake_dir, exist_ok=True)
    camj = json.load(open(os.path.join(a.work, "solve", "camera.json")))

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = a.samples
    scene.render.bake.use_selected_to_active = False
    scene.view_settings.view_transform = "Standard"

    # helpers the kit doesn't need
    for name in ("snow_skirt",):
        if name in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
    bpy.context.view_layer.update()

    baked = {}
    for ob in [o for o in bpy.data.objects if o.type == "MESH" and (o.name.startswith("cabin_") or o.name in ("arch", "sled"))]:
        px = a.cabin_px if ob.name.startswith("cabin_") else a.prop_px
        baked[ob.name] = bake_object(ob, px, bake_dir)

    project_terrain(bpy.data.objects["terrain"], camj, os.path.join(TEX, "ground2x.png"), bake_dir)
    n_pines, n_meshes = pine_kit()

    # the painting's camera, still, as the kit's camera
    cam = bpy.data.objects["camera"]
    cam.animation_data_clear()
    cam.data.animation_data_clear()
    painting_camera(cam, camj)
    cam.name = "painting_camera"
    cam.data.name = "painting_camera"

    for m in [m for m in bpy.data.materials if m.users == 0]:
        bpy.data.materials.remove(m)

    raw = os.path.join(a.work, "export", "village.raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", export_image_format="WEBP",
                              export_image_quality=a.webp_quality, export_apply=True, export_cameras=True,
                              export_lights=False, export_animations=False, export_yup=True,
                              export_texcoords=True, export_normals=False, export_tangents=False,
                              use_selection=False)
    print("raw glb:", os.path.getsize(raw), "bytes")

    packed = False
    if not a.no_pack:
        packed = gltfpack(raw, out)
    if not packed:
        shutil.copyfile(raw, out)
    info = {
        "source": "art/3d/village/source/painting.jpg (solved camera: tools/village3d/data/camera.json)",
        "units": "metres, Y-up (glTF); +X east, -Z north",
        "objects": {"cabins": sorted(n for n in baked if n.startswith("cabin_")), "props": sorted(n for n in baked if not n.startswith("cabin_")),
                    "pines": n_pines, "pine_meshes": n_meshes, "terrain": "terrain", "camera": "painting_camera"},
        "baked_px": {"cabin": a.cabin_px, "prop": a.prop_px},
        "webp_quality": a.webp_quality,
        "meshopt": packed,
        "bytes": os.path.getsize(out),
        "raw_bytes": os.path.getsize(raw),
    }
    with open(os.path.splitext(out)[0] + ".json", "w") as fh:
        json.dump(info, fh, indent=2)
    print(json.dumps(info, indent=2))


def gltfpack(src, dst):
    """meshopt geometry compression; keeps the WebP textures as they are. Returns False if gltfpack can't run."""
    exe = shutil.which("gltfpack")
    cmd = [exe] if exe else ["npx", "--yes", "gltfpack@0.24.0"]
    try:
        r = subprocess.run(cmd + ["-i", src, "-o", dst, "-c", "-kn", "-km"], capture_output=True, text=True, timeout=600)
    except (OSError, subprocess.TimeoutExpired) as e:
        print("gltfpack unavailable:", e)
        return False
    print(r.stdout[-2000:], r.stderr[-2000:])
    return r.returncode == 0 and os.path.exists(dst)


TEX = ""
main()
