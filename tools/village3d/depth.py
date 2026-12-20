"""
Monocular depth of the painting with Depth Anything V2 small, on CPU (design §B1).

    . tools/village3d/env.sh && v3d_python tools/village3d/depth.py painting.jpg $VILLAGE3D_SCRATCH/depth

Writes disparity.npy (relative inverse depth at the painting's size, float32) and disparity.png
(for looking at). The model is fetched once into $HF_HOME (pinned under /pantheon by env.sh).
"""

import os
import sys

import numpy as np
import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"


def main(src, out):
    assert os.environ.get("HF_HOME", "").startswith("/pantheon"), "source tools/village3d/env.sh first"
    os.makedirs(out, exist_ok=True)
    torch.set_num_threads(8)
    im = Image.open(src).convert("RGB")
    proc = AutoImageProcessor.from_pretrained(MODEL)
    model = AutoModelForDepthEstimation.from_pretrained(MODEL).eval()
    # Run at a larger input than the default 518 for finer drifts; the processor keeps the aspect.
    inputs = proc(images=im, return_tensors="pt", size={"height": 770, "width": 1372}, keep_aspect_ratio=True, ensure_multiple_of=14)
    with torch.no_grad():
        pred = model(**inputs).predicted_depth
    disp = torch.nn.functional.interpolate(pred[:, None], size=im.size[::-1], mode="bicubic", align_corners=False)[0, 0].numpy()
    disp = disp.astype(np.float32)
    np.save(os.path.join(out, "disparity.npy"), disp)
    v = (disp - disp.min()) / (np.ptp(disp) + 1e-9)
    Image.fromarray((v * 255).astype(np.uint8)).save(os.path.join(out, "disparity.png"))
    print("disparity", disp.shape, float(disp.min()), float(disp.max()))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
