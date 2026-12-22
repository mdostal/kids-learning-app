"""Composite Blender's transparent passes and measure the cutout on its original canvas."""
import json
import os
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WORK = Path(os.environ["VILLAGE3D_SCRATCH"])
RAW = WORK / "passes"
PROOF = WORK / "proof"
PROOF.mkdir(exist_ok=True)
INK = "#243555"


def match():
    ref = Image.open(WORK / "ref/sled.webp").convert("RGBA")
    model = Image.open(RAW / "match.png").convert("RGBA")
    a, b = [np.array(im)[:, :, 3] >= 128 for im in (ref, model)]
    iou = (a & b).sum() / (a | b).sum()
    print(f"Silhouette IoU {iou:.5f}")
    overlay = np.array(Image.blend(ref, model, .5))
    overlay[a & ~b] = (255, 136, 97, 255)
    overlay[b & ~a] = (37, 205, 197, 255)
    sheet = Image.new("RGB", (1500, 461), INK)
    draw = ImageDraw.Draw(sheet)
    for i, (im, text) in enumerate(zip([ref, model, Image.fromarray(overlay)],
            ["Painting", "Model", f"IoU {iou:.3f}     Coral = painting only    Teal = model only"])):
        x = 10 + i * 500
        sheet.paste(im, (x, 53), im)
        draw.text((x+5, 17), text, fill="white", font=ImageFont.load_default(size=18))
    sheet.save(PROOF / "match.png")


def turntable():
    sheet = Image.new("RGB", (4 * 960, 2 * 786), INK)
    for i in range(8):
        im = Image.open(RAW / f"turn{i}.png")
        x, y = i % 4 * 960, i // 4 * 786
        sheet.paste(im, (x, y), im)
        ImageDraw.Draw(sheet).text((x+36, y+38), f"{i*45}°", fill="white", font=ImageFont.load_default(size=31))
    sheet.save(PROOF / "turntable.png")


def snow():
    painting = Image.open(Path(__file__).resolve().parents[3] / "art/3d/village/source/painting.jpg").convert("RGB")
    plate = Image.open(WORK / "work/tex/ground.png").convert("RGB")
    # Feather only the patch occupied by the old sled into the original painting.
    mask = Image.new("L", painting.size)
    ImageDraw.Draw(mask).polygon([(39, 424), (91, 399), (161, 446), (154, 477),
                                  (110, 494), (37, 466)], fill=255)
    painting.paste(plate, mask=mask.filter(ImageFilter.GaussianBlur(3)))
    # A detached blue silhouette survives on the village clean plate to the
    # left of the launch point. Blend adjacent snow along the fall line.
    shade = Image.new("L", painting.size)
    ImageDraw.Draw(shade).polygon([(-20, 456), (58, 444), (115, 480), (60, 505),
                                    (-20, 477)], fill=255)
    drift = painting.crop((89, 470, 259, 560))
    painting.paste(drift, (0, 429), shade.filter(ImageFilter.GaussianBlur(5)).crop((0, 429, 170, 519)))
    return painting


def shaded(name):
    """Rasterize the projected mesh. Keep contact dark and blur the cast shadow."""
    im = Image.open(RAW / f"{name}.png").convert("RGBA")
    info = json.loads((RAW / f"{name}.json").read_text())
    scale = im.width / info["width"]
    triangles = np.load(RAW / f"{name}.npy")
    xy = triangles[:, :, :2] - (info["left"], info["top"])
    pixels = np.rint(xy * scale).astype(np.int32)
    heights = triangles[:, :, 2].mean(axis=1)

    def mask(limit, blur, opacity):
        raster = np.zeros((im.height, im.width), np.uint8)
        for face in pixels[heights < limit]:
            cv2.fillConvexPoly(raster, face, opacity)
        return Image.fromarray(raster).filter(ImageFilter.GaussianBlur(blur * scale))

    shadow = Image.new("RGBA", im.size, "#475882")
    shadow.putalpha(mask(np.inf, 2.45, 98))
    contact = Image.new("RGBA", im.size, "#352f46")
    contact.putalpha(mask(.09, 1.15, 156))
    shadow.alpha_composite(contact)
    shadow.alpha_composite(im)
    return shadow, info


def candidate():
    out = WORK / "candidate"
    out.mkdir(exist_ok=True)
    sprite, _ = shaded("sprite")
    path = out / "sled.webp"
    sprite.save(path, quality=91, method=6)
    ref = json.loads((WORK / "ref/sledArt.json").read_text())
    info = json.loads((RAW / "sledArt.json").read_text())

    def shape(value):
        if isinstance(value, dict):
            return {key: shape(child) for key, child in value.items()}
        return "number" if type(value) in (float, int) else type(value).__name__

    if shape(ref) != shape(info):
        raise ValueError("The projected rig must match the reference schema")
    with Image.open(path) as encoded:
        if (encoded.size != (480, info["height"]) or info["width"] != 480
                or encoded.mode != "RGBA" or path.stat().st_size >= 60000):
            raise ValueError("Expected a 480 px transparent sprite under 60 KB")
        print(f"Candidate {encoded.width} x {encoded.height}, {path.stat().st_size} bytes")
    (out / "sledArt.json").write_text(json.dumps(info, indent=2) + "\n")

    colors = {"nearEdge": "#fff396", "rail": "#2d1e41", "seat": "#00fbf0",
              "ground": "#d72755", "across": "#204cc2"}
    sheet = Image.new("RGB", (1000, 510), "#e6edf7")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=18)
    for x, folder, rig, label in [(10, WORK / "ref", ref, "Painting · measured"),
                                   (510, out, info, "Map camera · projected")]:
        im = Image.open(folder / "sled.webp").convert("RGBA")
        y = 49 + (393-im.height)//2
        sheet.paste(im, (x, y), im)
        draw.text((x+8, 15), f"{label}   {im.width} x {im.height}", fill=INK, font=font)
        for name, color in colors.items():
            if name == "across":
                a = rig["ground"]["front"]
                b = {k: a[k] + rig[name][k] for k in ("x", "y")}
            else:
                a, b = rig[name]["back"], rig[name]["front"]
            start, end = [(x+p["x"], y+p["y"]) for p in (a, b)]
            draw.line((start, end), fill=color, width=1 if name == "rail" else 2)
            for point in (start, end):
                draw.circle(point, 2.5, fill=color)
    for i, (name, color) in enumerate(colors.items()):
        x = 50 + i*190
        draw.rounded_rectangle((x, 469, x+32, 479), 5, fill=color, outline=INK)
        draw.text((x+44, 463), name, fill=INK, font=font)
    sheet.save(PROOF / "candidate-vs-ref.png")


def composite(base, name):
    im, info = shaded(name)
    left, top, width = info["left"], info["top"], info["width"]
    tile = base.crop((left, top, left+width, top+width)).resize(im.size, Image.Resampling.BICUBIC)
    tile.paste(im, mask=im)
    # Downsample only the moving layer so the fixed painting never shimmers.
    frame = base.copy()
    layer = im.resize((width, width), Image.Resampling.LANCZOS)
    frame.paste(layer, (left, top), layer)
    return frame, tile


def seats():
    _, tile = composite(snow(), "seats")
    tile.save(PROOF / "seats.png")


def hill():
    base = snow()
    for name in ("crest", "middle", "bottom"):
        frame, tile = composite(base, name)
        frame.save(PROOF / f"hill-{name}.png")
        tile.save(PROOF / f"hill-{name}-3x.png")


def ride():
    base = snow()
    frames = WORK / "frames"
    frames.mkdir(exist_ok=True)
    sheet = None
    picks = list(np.rint(np.linspace(0, 74, 10)).astype(int))
    for i in range(75):
        frame, tile = composite(base, f"ride{i:04}")
        frame.save(frames / f"{i:04}.png", compress_level=1)
        if i in picks:
            j = picks.index(i)
            size = tile.width + 4
            if sheet is None:
                sheet = Image.new("RGB", (5*size+4, 2*size+4), INK)
            x, y = 4 + j%5*size, 4 + j//5*size
            sheet.paste(tile, (x, y))
            draw = ImageDraw.Draw(sheet)
            draw.rounded_rectangle((x+10, y+10, x+90, y+42), 7, fill=INK)
            draw.text((x+19, y+14), f"{i/25:.2f} s", fill="white", font=ImageFont.load_default(size=19))
    sheet.save(PROOF / "ride-contact.png")


if __name__ == "__main__":
    for make in (match, turntable, hill, seats, ride, candidate):
        if make.__name__ in sys.argv:
            make()
