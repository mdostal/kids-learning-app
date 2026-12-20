"""
Blender: open the exported kit and render it from its own painting camera (and one angle off it),
then compare with the painting. Proves the .glb alone reproduces the view (story gpu3d-10).

    v3d_blender -b -P tools/village3d/check_glb.py -- --glb art/3d/village/village.glb \
        --painting art/3d/village/source/painting.jpg --out $VILLAGE3D_SCRATCH/export/check
Prints and writes check.json: {"mae_255": .., "renders": [..]}; exits 1 if the camera is missing or the MAE is over --max-mae.
"""

import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--glb", required=True)
    p.add_argument("--painting", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--max-mae", type=float, default=18.0)  # 16.6 at the first export: pines carry strip textures (MAE ~44 there), the rest ~11.6
    return p.parse_args(argv)


def main():
    a = args()
    os.makedirs(a.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(a.glb))
    scene = bpy.context.scene
    cams = [o for o in scene.objects if o.type == "CAMERA"]
    if not cams:
        print(json.dumps({"error": "no camera in the kit"}))
        sys.exit(1)
    cam = cams[0]
    scene.camera = cam
    paint = bpy.data.images.load(os.path.abspath(a.painting))
    W, H = paint.size
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 16
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.80, 0.90, 1.0)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    renders = []

    def render(name):
        path = os.path.join(a.out, name)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        renders.append(path)
        return path

    first = render("kit-painting-camera.png")
    # one view 35 degrees round the view centre, to show the kit holds its shape away from the painting's camera
    m = cam.matrix_world.copy()
    loc = m.translation.copy()
    fwd = m.to_3x3() @ Vector((0, 0, -1))
    target = loc + fwd * (-loc.z / fwd.z)  # where the painting's view centre meets the ground
    rot = math.radians(35.0)
    o = loc - target  # rotate about the world up axis (the importer brings Y-up glTF back to Z-up)
    off = Vector((o.x * math.cos(rot) - o.y * math.sin(rot), o.x * math.sin(rot) + o.y * math.cos(rot), o.z))
    # the importer leaves the camera in quaternion mode (and gltfpack may parent it): set the world matrix
    new_loc = target + off
    mw = (target - new_loc).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    mw.translation = new_loc
    cam.matrix_world = mw
    render("kit-35deg.png")

    rimg = bpy.data.images.load(first)
    r = np.array(rimg.pixels[:], np.float32).reshape(H, W, 4)[..., :3]
    p = np.array(paint.pixels[:], np.float32).reshape(H, W, -1)[..., :3]
    mae = float(np.abs(r - p).mean() * 255.0)
    result = {"glb": os.path.basename(a.glb), "glb_bytes": os.path.getsize(a.glb), "mae_255": round(mae, 2), "renders": [os.path.basename(r) for r in renders]}
    with open(os.path.join(a.out, "check.json"), "w") as fh:
        json.dump(result, fh, indent=1)
    print("CHECK " + json.dumps(result))
    sys.exit(0 if mae <= a.max_mae else 1)


main()
