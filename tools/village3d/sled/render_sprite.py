"""Blender cameras for sled proofs and sprite. Finish the PNG passes with sheets.py."""
import json
import math
import os
from pathlib import Path
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from build_scene import Projection, terrain_height
from sled import hill
from sled.build_sled import P, S, build, local

WORK = Path(os.environ["VILLAGE3D_SCRATCH"])
RAW = WORK / "passes"
RAW.mkdir(exist_ok=True)
scene = bpy.context.scene
KEY = (1.12, .46, 1)  # the painted sled throws a blue-grey shadow down and left
WINDOW = 192


def light(direction, energy, color, size):
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    sun.rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()
    sun.data.energy, sun.data.angle, sun.data.color = energy, size, color
    return sun


def studio():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 20
    scene.cycles.max_bounces = 2
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.75, .81, 1, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = .42
    key = light((5, 1, 3), 3.1, (1, .91, .78), .34)
    light((-2, 3, 3), .95, (1, .83, .65), .45)
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    return build(scene.collection), key


def render(name, w, h):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = str(RAW / (name + ".png"))
    bpy.ops.render.render(write_still=True)


def portrait(az, elevation, width, target, pixel, roll=0, distance=None):
    a, b = map(math.radians, (az, elevation))
    eye = Vector((math.sin(a)*math.cos(b), -math.cos(a)*math.cos(b), math.sin(b)))
    right = Vector((math.cos(a), math.sin(a), 0))
    up = eye.cross(right)
    r = math.radians(roll)
    right, up = right*math.cos(r) + up*math.sin(r), up*math.cos(r) - right*math.sin(r)
    cam = scene.camera
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = width * S
    cam.matrix_world = Matrix((right, up, eye)).transposed().to_4x4()
    cam.location = target + eye*(distance or 8) - right*pixel[0]*S + up*pixel[1]*S
    if distance:
        cam.data.type = "PERSP"
        cam.data.lens = cam.data.sensor_width * distance / (width * S)


def map_camera(proj, left, top, width, height):
    """Render a window of the solved pinhole camera, without changing its rays."""
    cam = scene.camera
    cam.matrix_world = proj.camera_matrix()
    cam.data.type = "PERSP"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.lens = cam.data.sensor_width * proj.f / width
    cam.data.shift_x = (left + width/2 - proj.W/2) / width
    cam.data.shift_y = (proj.H/2 - top - height/2) / width
    cam.data.clip_end = 300


def project(proj, obj, point):
    (u, v), _ = proj.uv(obj.matrix_world @ point)
    return u * proj.W, (1-v) * proj.H


def shadow(proj, obj, name):
    """Project the actual triangles down the key light onto the runners' plane.

    Keep their heights for penumbra widths. This includes the mannequins, and
    works on the local slope without requiring a full terrain render.
    """
    bpy.context.view_layer.update()
    world = obj.matrix_world
    sun = np.array(world.to_3x3().transposed() @ Vector(KEY))
    layers = []
    eye = np.array(proj.R) @ np.array(world.to_3x3())
    origin = np.array(proj.R @ (world.translation - proj.C))
    for part in [obj, *obj.children_recursive]:
        if part.type != "MESH":
            continue
        mesh = part.data
        verts = np.empty((len(mesh.vertices), 3), np.float32)
        mesh.vertices.foreach_get("co", verts.ravel())
        indices = np.empty((len(mesh.loop_triangles), 3), np.int32)
        mesh.loop_triangles.foreach_get("vertices", indices.ravel())
        transform = np.array(world.inverted() @ part.matrix_world)
        xyz = verts @ transform[:3, :3].T + transform[:3, 3]
        height = xyz[:, 2].copy()
        xyz -= height[:, None] * sun / sun[2]
        rays = xyz @ eye.T + origin
        uv = rays[:, :2] * proj.f / rays[:, 2:] + (proj.W/2, proj.H/2)
        layers.append(np.column_stack((uv, height))[indices])
    triangles = np.concatenate(layers).astype(np.float32)
    np.save(RAW / f"{name}.npy", triangles)
    return triangles[:, :, :2].reshape(-1, 2)


def sprite(proj, obj):
    # Frame the wood and the soft edge of its shadow in the same camera window.
    cast = shadow(proj, obj, "sprite")
    pixels = np.array([project(proj, obj, v.co) for v in obj.data.vertices])
    left, top = np.minimum(pixels.min(axis=0)-.6, cast.min(axis=0)-7)
    right, bottom = np.maximum(pixels.max(axis=0)+.6, cast.max(axis=0)+7)
    width = right-left
    scale = 480/width
    height = math.ceil((bottom-top)*scale)
    map_camera(proj, left, top, width, height/scale)
    render("sprite", 480, height)
    (RAW / "sprite.json").write_text(json.dumps(dict(left=left, top=top, width=width)))

    def point(x, y, z):
        u, v = project(proj, obj, local(x, y, z))
        return dict(x=round((u-left)*scale, 2), y=round((v-top)*scale, 2))

    def line(x0, x1, y, z):
        return dict(back=point(x0, y, z), front=point(x1, y, z))

    h, half = P["deck_height"], P["deck_width"]/2
    front = P["deck_length"]-3
    near, far = [point(P["origin_x"], y, 0) for y in (-P["runner_spacing"]/2, P["runner_spacing"]/2)]
    info = dict(file="props/sled.webp", width=480, height=height,
                nearEdge=line(17, front, -half, h-3),
                rail=line(17, front, 3-half, h),
                seat=line(17, front, -half, h-P["plank_thickness"]/2),
                ground=line(P["tail"]+4, P["front_leg"], -P["runner_spacing"]/2, 0),
                across={axis: round(far[axis]-near[axis], 2) for axis in ("x", "y")})
    # The bare hill is a separate, unchanged painting asset.
    info["bare"] = json.loads((WORK / "ref/sledArt.json").read_text())["bare"]
    (RAW / "sledArt.json").write_text(json.dumps(info, indent=2) + "\n")


def rider(marker, size, color):
    """A seated wooden dummy, with the pelvis tangent to the seat plane."""
    mat = bpy.data.materials.new(marker.name + " dummy")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .85
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)

    def oval(pos, radii, tilt=0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20)
        part = bpy.context.object
        part.parent = marker
        part.location = Vector(pos) * size
        part.scale = Vector(radii) * size
        part.rotation_euler.y = math.radians(tilt)
        part.data.materials.append(mat)
        part.data.polygons.foreach_set("use_smooth", [True]*len(part.data.polygons))

    oval((0, 0, .18), (.235, .28, .18))
    oval((0, 0, .49), (.235, .29, .42), 6)
    oval((.065, 0, 1.09), (.314, .313, .34))
    for sign in (-1, 1):
        oval((.28, sign*.147, .16), (.33, .126, .137), -5)
        oval((.195, sign*.29, .484), (.116, .112, .307), -40)
        oval((.55, sign*.147, .145), (.145, .127, .145))


def hill_pass(proj, height, obj, t, name, scale):
    obj.matrix_world = hill.pose(proj, height, t)
    u, v = hill.path(t)
    left, top = round(u)-98, round(v)-112
    map_camera(proj, left, top, WINDOW, WINDOW)
    shadow(proj, obj, name)
    render(name, WINDOW * scale, WINDOW * scale)
    (RAW / f"{name}.json").write_text(json.dumps(dict(left=left, top=top, width=WINDOW)))


def on_snow(obj, key, modes):
    key.rotation_euler = Vector(KEY).to_track_quat("Z", "Y").to_euler()
    proj = Projection(json.loads((HERE.parent / "data/camera.json").read_text()))
    height = terrain_height(np.load(WORK / "work/terrain/terrain.npz"))
    obj.matrix_world = hill.pose(proj, height, 0)
    if "sprite" in modes:
        sprite(proj, obj)
    if "hill" in modes:
        for i, name in enumerate(("crest", "middle", "bottom")):
            hill_pass(proj, height, obj, i/2, name, 3)
    if "ride" in modes or "seats" in modes:
        rider(bpy.data.objects["seat_back"], 1.12, (.29, .32, .36))
        rider(bpy.data.objects["seat_front"], .82, (.56, .53, .49))
        if "seats" in modes:
            hill_pass(proj, height, obj, .5, "seats", 4)
        if "ride" in modes:
            scene.cycles.samples = 6
            for i in range(75):
                t = i/74
                hill_pass(proj, height, obj, t*t*(3-2*t), f"ride{i:04}", 2)


def main():
    start = time.monotonic()
    obj, key = studio()
    if "match" in sys.argv:
        portrait(43.35, 35.78, 480, local(140, 0, 100), (206.9-240, 186-196.5), -1.423, S*5216)
        render("match", 480, 393)
    if "turntable" in sys.argv:
        for i in range(8):
            portrait(45*i, 23, 570, local(186, 0, 88), (0, 0))
            render(f"turn{i}", 960, 786)
    modes = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ["sprite"]
    if set(modes) & {"sprite", "hill", "ride", "seats"}:
        on_snow(obj, key, modes)
    print("Render seconds:", round(time.monotonic()-start, 2))


if __name__ == "__main__":
    main()
