"""
Blender source for the Rich arrival clip and the Lite layers (PANT-2665,
docs/plan/arrival-clip-and-exit-moments.md §3.1 and §4). Runs on dragon, never on the Mac lane.

The scene is built from this script, so it is the source: there is no hand-edited .blend to keep in
sync. `--save` writes one for looking at.

    blender -b -P tools/arrival/render.py -- \
        --landing public/assets/lantern/arrival/landing.webp \
        --backdrop public/assets/lantern/worlds/backdrop.webp \
        --backdrop-rect X,Y,W,H \
        --out build/arrival [--save build/arrival/arrival.blend] [--frames 50]

How the match-cut works: the painting is camera-projected from the landing camera. `landing.webp`
is the exact Phaser frame (map at view zoom 1, centred on L, no actors), so from the landing pose
the render reproduces it pixel for pixel, whatever the geometry under it. Outside the landing
frustum, the ground carries the backdrop (every painted tile) mapped top-down. Pines are 3D cones
that carry the same projection, so they lean with real parallax during the swoop and line up at
the end.

Units: 1 Blender unit = 100 painting px. The ground is the z = 0 plane; painting y runs south, so
Blender y = -painting y / 100.

Outputs under --out:
    frames/0001.png ...      the clip (24 fps, 1180x820), for encode.sh
    lite/1-sky.png ...       the 4 Lite layers at the landing camera, for lite-export.mjs
"""

import argparse
import math
import sys

import bpy
from mathutils import Vector

W, H = 1180, 820
FPS = 24
HOLD = 6  # last frames held still on the landing pose (0.25 s)
L = (765.0, 500.0)  # landing centre in painting px (src/core/lantern/arrival.ts ARRIVAL.landing)
FOV_LANDING, FOV_BANK, FOV_VISTA = 18.0, 28.0, 38.0  # vertical FOV, degrees
PITCH = 52.0  # landing camera's tilt down from the horizon; tune to the painting's own oblique look
SENSOR_H = 24.0


def args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--landing", required=True)
    p.add_argument("--backdrop", required=True)
    p.add_argument("--backdrop-rect", required=True, help="backdrop's rect in painting px: PAINTED_BOUNDS in src/core/lantern/worldMap.ts")
    p.add_argument("--scale", type=float, default=820 / 768 * 1.45 * 0.8, help="HOME_MAP.scale (world px per painting px)")
    p.add_argument("--out", required=True)
    p.add_argument("--save")
    p.add_argument("--frames", type=int, default=50, help="43..58 (1.8..2.4 s at 24 fps), hold included")
    p.add_argument("--samples", type=int, default=64)
    return p.parse_args(argv)


def lens_for(fov_deg):
    """Focal length (mm) for a vertical FOV on a 24 mm-high sensor."""
    return SENSOR_H / (2 * math.tan(math.radians(fov_deg) / 2))


def ground_point(px, py):
    return Vector((px / 100.0, -py / 100.0, 0.0))


def landing_pose(view_h_painting):
    """Camera location and rotation that frame `view_h_painting` px of ground (vertically) around L."""
    fov = math.radians(FOV_LANDING)
    pitch = math.radians(PITCH)
    # Distance along the view ray so the ground strip under the frame's vertical centre line spans the
    # view height. Exact for the centre line; the long lens keeps the edges within about 1.5%.
    half = view_h_painting / 200.0
    dist = half * math.sin(pitch) / math.tan(fov / 2)
    target = ground_point(*L)
    loc = target + Vector((0.0, -math.cos(pitch) * dist, math.sin(pitch) * dist))
    rot = (math.radians(90.0) - pitch, 0.0, 0.0)
    return loc, rot, dist


def image_node(nodes, path):
    n = nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(path)
    n.extension = "EXTEND"
    return n


def projected_material(landing_path, backdrop_path, rect):
    """Landing frame through the 'landing' UV inside 0..1, the backdrop through the 'world' UV elsewhere."""
    m = bpy.data.materials.new("projected")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    emit = nodes.new("ShaderNodeEmission")  # the painting is already lit: show it as painted
    links.new(emit.outputs[0], out.inputs["Surface"])

    uv_land = nodes.new("ShaderNodeUVMap")
    uv_land.uv_map = "landing"
    uv_world = nodes.new("ShaderNodeUVMap")
    uv_world.uv_map = "world"
    land = image_node(nodes, landing_path)
    land.interpolation = "Closest"  # the landing pose samples it 1:1
    world = image_node(nodes, backdrop_path)
    links.new(uv_land.outputs[0], land.inputs[0])
    links.new(uv_world.outputs[0], world.inputs[0])

    # inside = 0 <= u <= 1 and 0 <= v <= 1
    sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(uv_land.outputs[0], sep.inputs[0])
    inside = None
    for axis in ("X", "Y"):
        for op, edge in (("GREATER_THAN", -0.0005), ("LESS_THAN", 1.0005)):
            c = nodes.new("ShaderNodeMath")
            c.operation = op
            c.inputs[1].default_value = edge
            links.new(sep.outputs[axis], c.inputs[0])
            if inside is None:
                inside = c
            else:
                mul = nodes.new("ShaderNodeMath")
                mul.operation = "MULTIPLY"
                links.new(inside.outputs[0], mul.inputs[0])
                links.new(c.outputs[0], mul.inputs[1])
                inside = mul
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    links.new(inside.outputs[0], mix.inputs["Factor"])
    links.new(world.outputs["Color"], mix.inputs["A"])
    links.new(land.outputs["Color"], mix.inputs["B"])
    links.new(mix.outputs["Result"], emit.inputs["Color"])
    m["backdrop_rect"] = rect
    return m


def world_uv(obj, rect):
    """Top-down UV of the backdrop picture: painting rect -> 0..1."""
    x, y, w, h = rect
    me = obj.data
    uv = me.uv_layers.new(name="world")
    for loop in me.loops:
        co = obj.matrix_world @ me.vertices[loop.vertex_index].co
        px, py = co.x * 100.0, -co.y * 100.0
        uv.data[loop.index].uv = ((px - x) / w, 1.0 - (py - y) / h)


def landing_uv(obj, cam):
    """UV of the landing frame as seen from the landing camera (a camera projection, baked once)."""
    from bpy_extras.object_utils import world_to_camera_view

    scene = bpy.context.scene
    me = obj.data
    uv = me.uv_layers.new(name="landing")
    for loop in me.loops:
        co = obj.matrix_world @ me.vertices[loop.vertex_index].co
        p = world_to_camera_view(scene, cam, co)
        uv.data[loop.index].uv = (p.x, p.y)


def build(a):
    rect = tuple(float(v) for v in a.backdrop_rect.split(","))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = a.samples
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, a.frames
    scene.view_settings.view_transform = "Standard"  # no filmic curve: the projection must come back unchanged

    view_h = H / a.scale  # painting px the landing frame shows vertically
    cam_data = bpy.data.cameras.new("landing")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = SENSOR_H
    cam_data.lens = lens_for(FOV_LANDING)
    cam = bpy.data.objects.new("camera", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    loc, rot, dist = landing_pose(view_h)
    cam.location, cam.rotation_euler = loc, rot

    village = bpy.data.collections.new("village")
    pines = bpy.data.collections.new("pines")
    sky = bpy.data.collections.new("sky")
    bokeh = bpy.data.collections.new("bokeh")
    for c in (sky, pines, village, bokeh):
        scene.collection.children.link(c)

    # Ground: the backdrop's whole rect, subdivided so the baked landing UV stays exact.
    x, y, w, h = rect
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=96, size=1)
    ground = bpy.context.active_object
    village.objects.link(ground)
    scene.collection.objects.unlink(ground)
    ground.scale = (w / 100.0, h / 100.0, 1.0)
    ground.location = (x / 100.0 + w / 200.0, -(y / 100.0 + h / 200.0), 0.0)
    bpy.ops.object.transform_apply(location=True, scale=True)

    mat = projected_material(a.landing, a.backdrop, rect)
    world_uv(ground, rect)
    landing_uv(ground, cam)
    ground.data.materials.append(mat)

    # Back pines on the ridge north of the village: cones that carry the same projection.
    for i in range(14):
        px = L[0] - 520 + i * 80 + (i % 3) * 17
        py = L[1] - 300 - (i % 4) * 22
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.22, depth=0.9, location=(px / 100.0, -py / 100.0, 0.45))
        tree = bpy.context.active_object
        pines.objects.link(tree)
        scene.collection.objects.unlink(tree)
        bpy.ops.object.transform_apply(location=True)
        world_uv(tree, rect)
        landing_uv(tree, cam)
        tree.data.materials.append(mat)

    # Sky and far ridge: a pale winter gradient behind everything.
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.78, 0.84, 0.93, 1.0)

    # Foreground bokeh: snow discs and lantern-light circles close to the lens, out of focus.
    for i in range(18):
        a_ = i * 2.399963
        r = 0.6 + (i % 5) * 0.25
        off = Vector((math.cos(a_) * r, 0.0, math.sin(a_) * r * 0.6))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03 + (i % 3) * 0.015, location=loc + Vector((0.0, 2.0, -1.6)) + off)
        flake = bpy.context.active_object
        bokeh.objects.link(flake)
        scene.collection.objects.unlink(flake)
        m = bpy.data.materials.new(f"bokeh{i}")
        m.use_nodes = True
        e = m.node_tree.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (1.0, 0.86, 0.55, 1.0) if i % 4 == 0 else (1.0, 1.0, 1.0, 1.0)
        e.inputs["Strength"].default_value = 1.5
        m.node_tree.links.new(e.outputs[0], m.node_tree.nodes["Material Output"].inputs["Surface"])
        flake.data.materials.append(m)
        flake.hide_render = False

    return scene, cam, loc, rot, dist, (sky, pines, village, bokeh)


def key_swoop(scene, cam, loc, rot, dist, frames):
    """Ridge vista at 38° -> low bank pass at 28° -> landing at 18°, a dolly-zoom, held for the last 6 frames."""
    target = ground_point(*L)
    land_frame = frames - HOLD + 1

    def pose(fov, pitch_deg, yaw_deg, side):
        # Keep the frame height on the ground about constant as the FOV narrows: the dolly-zoom.
        d = dist * math.tan(math.radians(FOV_LANDING) / 2) / math.tan(math.radians(fov) / 2)
        p, yw = math.radians(pitch_deg), math.radians(yaw_deg)
        off = Vector((math.sin(yw) * math.cos(p) * d + side, -math.cos(yw) * math.cos(p) * d, math.sin(p) * d))
        return target + off, (math.radians(90.0) - p, 0.0, yw)

    keys = [
        (1, *pose(FOV_VISTA, 30.0, -24.0, -1.5), FOV_VISTA),
        (max(2, round(land_frame * 0.55)), *pose(FOV_BANK, 38.0, -10.0, -0.4), FOV_BANK),
        (land_frame, loc, rot, FOV_LANDING),
        (frames, loc, rot, FOV_LANDING),
    ]
    for f, l, r, fov in keys:
        scene.frame_set(f)
        cam.location, cam.rotation_euler = l, r
        cam.data.lens = lens_for(fov)
        cam.keyframe_insert("location")
        cam.keyframe_insert("rotation_euler")
        cam.data.keyframe_insert("lens")
    for fc in list(cam.animation_data.action.fcurves) + list(cam.data.animation_data.action.fcurves):
        for k in fc.keyframe_points:
            k.interpolation = "BEZIER"
            k.easing = "EASE_OUT"

    # Tilt-shift: focus on the plaza, f/1.4-like miniature blur that closes to none by the first held frame.
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = dist
    for f, fstop, on in ((1, 1.4, True), (land_frame - 1, 16.0, True), (land_frame, 16.0, False)):
        scene.frame_set(f)
        cam.data.dof.aperture_fstop = fstop
        cam.data.dof.use_dof = on
        cam.data.dof.keyframe_insert("aperture_fstop")
        cam.data.dof.keyframe_insert("use_dof")


def render_clip(scene, out):
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = f"{out}/frames/"
    scene.render.film_transparent = False
    bpy.ops.render.render(animation=True)


def render_lite(scene, cam, collections, out):
    """Each Lite layer alone at the landing pose, with alpha (the sky layer is opaque)."""
    sky, pines, village, bokeh = collections
    scene.frame_set(scene.frame_end)
    cam.data.dof.use_dof = False
    layers = [("1-sky", []), ("2-pines", [pines]), ("3-village", [village]), ("4-bokeh", [bokeh])]
    for name, show in layers:
        for c in (pines, village, bokeh):
            c.hide_render = c not in show
        scene.render.film_transparent = name != "1-sky"
        scene.render.image_settings.color_mode = "RGB" if name == "1-sky" else "RGBA"
        scene.render.filepath = f"{out}/lite/{name}.png"
        bpy.ops.render.render(write_still=True)
    for c in (pines, village, bokeh):
        c.hide_render = False


def main():
    a = args()
    if not 43 <= a.frames <= 58:
        raise SystemExit("--frames must be 43..58 (1.8..2.4 s at 24 fps)")
    scene, cam, loc, rot, dist, collections = build(a)
    key_swoop(scene, cam, loc, rot, dist, a.frames)
    # The bokeh discs are foreground only for the Lite layer; the clip's blur comes from the depth of field.
    collections[3].hide_render = True
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=a.save)
    render_clip(scene, a.out)
    collections[3].hide_render = False
    render_lite(scene, cam, collections, a.out)


main()
