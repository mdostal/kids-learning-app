"""
The founder's review page for the 3D village test render (story gpu3d-10, his gate).

    . tools/village3d/env.sh && v3d_python tools/village3d/review.py --work $VILLAGE3D_SCRATCH \
        --today public/assets/lantern/arrival/lantern-hollow.mp4 --painting art/3d/village/source/painting.jpg

Writes into --work/review/ (index.html is self-contained: every picture and clip is inlined; the files sit beside it too):
    index.html                  the page
    today.mp4, village3d-test.mp4  the two clips side by side (the new one from encode.sh)
    contact-today.png, contact-3d.png   frame contact sheets
    closeups.png + closeups/*.png       each cabin from 3 angles
    last-frame-vs-painting.png          the render's last frame beside the same view of the painting
    notes.json                          the numbers shown on the page
"""

import argparse
import base64
import html
import json
import math
import os
import re
import shutil
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

W, H = 1180, 820


def font(size):
    for f in ("/usr/share/fonts/TTF/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/noto/NotoSans-Regular.ttf"):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def frames_of(mp4, outdir):
    os.makedirs(outdir, exist_ok=True)
    subprocess.run(["nice", "-n", "10", "ffmpeg", "-v", "error", "-y", "-i", mp4, os.path.join(outdir, "%04d.png")], check=True)
    return sorted(os.path.join(outdir, f) for f in os.listdir(outdir) if f.endswith(".png"))


def contact(frames, fps, out, title, n=10, cols=5, tw=354):
    idx = [round(i * (len(frames) - 1) / (n - 1)) for i in range(n)]
    th = round(tw * H / W)
    rows = math.ceil(n / cols)
    pad, head = 8, 44
    sheet = Image.new("RGB", (cols * (tw + pad) + pad, head + rows * (th + pad + 22) + pad), (24, 26, 34))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 10), title, fill=(240, 240, 245), font=font(22))
    for k, i in enumerate(idx):
        im = Image.open(frames[i]).convert("RGB").resize((tw, th), Image.LANCZOS)
        x, y = pad + (k % cols) * (tw + pad), head + (k // cols) * (th + pad + 22)
        sheet.paste(im, (x, y))
        d.text((x, y + th + 3), f"frame {i + 1} · {i / fps:.2f} s", fill=(200, 205, 215), font=font(15))
    sheet.save(out)
    return idx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--today", required=True)
    ap.add_argument("--painting", required=True)
    ap.add_argument("--kit-check", help="check_glb.py's --out folder: shows the exported .glb rendered by itself")
    a = ap.parse_args()
    rv = os.path.join(a.work, "review")
    os.makedirs(os.path.join(rv, "closeups"), exist_ok=True)
    shutil.copy(a.today, os.path.join(rv, "today.mp4"))
    cam = json.load(open(os.path.join(a.work, "solve", "camera.json")))

    tmp = os.path.join(a.work, "render", "today-frames")
    shutil.rmtree(tmp, ignore_errors=True)
    today = frames_of(a.today, tmp)
    new = sorted(os.path.join(a.work, "render", "frames", f) for f in os.listdir(os.path.join(a.work, "render", "frames")))
    contact(today, 24, os.path.join(rv, "contact-today.png"), f"Today's clip (2D warp of the flat painting): {len(today)} frames, {len(today) / 24:.2f} s")
    contact(new, 25, os.path.join(rv, "contact-3d.png"), f"3D village test render: {len(new)} frames, {len(new) / 25:.2f} s")

    # Close-ups: 3 cabins x 3 angles.
    tags = [("painting-side", "from the painting's side"), ("west", "55° round to the west"), ("back", "from behind")]
    names = [("center", "Centre cabin"), ("left", "Left cabin (log, garland)"), ("right", "Right cabin (timber frame)")]
    tw, th, pad, lab = 472, 328, 8, 26
    sheet = Image.new("RGB", (pad + 3 * (tw + pad), 44 + 3 * (th + lab + pad)), (24, 26, 34))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 10), "Close-ups: each cabin from 3 angles (backs and sides are the Gemini wall paintings; roof backs are shaded snow)", fill=(240, 240, 245), font=font(18))
    for r, (n, nlabel) in enumerate(names):
        for c, (t, tlabel) in enumerate(tags):
            src = os.path.join(a.work, "render", "closeups", f"{n}-{t}.png")
            shutil.copy(src, os.path.join(rv, "closeups", f"{n}-{t}.png"))
            im = Image.open(src).convert("RGB").resize((tw, th), Image.LANCZOS)
            x, y = pad + c * (tw + pad), 44 + r * (th + lab + pad)
            d.text((x, y), f"{nlabel}, {tlabel}", fill=(200, 205, 215), font=font(15))
            sheet.paste(im, (x, y + lab))
    sheet.save(os.path.join(rv, "closeups.png"))

    # Last frame vs the painting seen through the same camera (the clip is 1180x820: it shows the
    # painting's full height and the middle 1105 px of its width).
    pw, ph = cam["image_size"]
    vis_w = ph * W / H
    x0 = (pw - vis_w) / 2
    painting = Image.open(a.painting).convert("RGB").crop((round(x0), 0, round(x0 + vis_w), ph)).resize((W, H), Image.LANCZOS)
    last = Image.open(new[-1]).convert("RGB")
    diff = ImageChops.difference(last, painting)
    mae = sum(ImageStat.Stat(diff).mean) / 3
    grey = diff.convert("L").point(lambda v: min(255, v * 4))
    tw2 = 590
    th2 = round(tw2 * H / W)
    side = Image.new("RGB", (3 * tw2 + 4 * pad, th2 + 60), (24, 26, 34))
    d = ImageDraw.Draw(side)
    for k, (im, t) in enumerate(((last, "3D render, last frame"), (painting, "The painting, same view"), (Image.merge("RGB", (grey, grey, grey)), f"Difference x4 (mean {mae:.1f}/255)"))):
        x = pad + k * (tw2 + pad)
        d.text((x, 12), t, fill=(230, 232, 240), font=font(18))
        side.paste(im.resize((tw2, th2), Image.LANCZOS), (x, 44))
    side.save(os.path.join(rv, "last-frame-vs-painting.png"))
    last.save(os.path.join(rv, "last-frame.png"))
    painting.save(os.path.join(rv, "painting-same-view.png"))

    notes = json.load(open(os.path.join(a.work, "review", "notes-in.json"))) if os.path.exists(os.path.join(rv, "notes-in.json")) else {}
    if a.kit_check and os.path.exists(os.path.join(a.kit_check, "check.json")):
        kit = json.load(open(os.path.join(a.kit_check, "check.json")))
        os.makedirs(os.path.join(rv, "kit"), exist_ok=True)
        for r in kit["renders"]:
            shutil.copy(os.path.join(a.kit_check, r), os.path.join(rv, "kit", r))
        notes["kit"] = kit
    notes.update({"last_frame_mae_255": round(mae, 2), "camera_error_px": cam["error_px"], "focal_px": cam["focal_px"],
                  "fov_deg": cam["fov_deg"], "pitch_deg": cam["camera"]["pitch_deg"], "camera_height_m": cam["camera"]["location_m"][2],
                  "frames_today": len(today), "frames_3d": len(new)})
    json.dump(notes, open(os.path.join(rv, "notes.json"), "w"), indent=1)
    write_html(rv, notes)
    print("review page:", os.path.join(rv, "index.html"))


def kit_section(kit):
    if not kit:
        return ""
    figs = "".join(f'<figure><img src="kit/{html.escape(r)}" alt="{html.escape(cap)}"><figcaption>{html.escape(cap)}</figcaption></figure>'
                   for r, cap in zip(kit["renders"], ("From the painting's camera", "35° round the view centre")))
    return f"""<h2>The game kit by itself (art/3d/village/{html.escape(kit["glb"])}, {kit["glb_bytes"] / 1048576:.2f} MiB)</h2>
<p>The same village exported for the game: one baked texture per cabin, the ground projected, the pines as shared meshes. It was loaded back into Blender and rendered with nothing else. From the painting's camera the mean difference is {kit["mae_255"]}/255. It is higher than the render's because the kit's pines carry strip textures instead of your painted pixels.</p>
<div class="pair">{figs}</div>
"""


def write_html(rv, n):
    e = n["camera_error_px"]
    honest = n.get("honest", [])
    fixes = n.get("fixes", [])
    li = lambda xs: "".join(f"<li>{html.escape(x)}</li>" for x in xs)
    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>3D village test render</title>
<style>
:root {{ --bg:#f6f4ef; --fg:#1d1f24; --muted:#5b6070; --card:#fff; --line:#e2ddd2; --accent:#b4532a; }}
@media (prefers-color-scheme: dark) {{ :root {{ --bg:#16181d; --fg:#eceef2; --muted:#a3a8b5; --card:#20232a; --line:#2e323b; --accent:#e58a5c; }} }}
* {{ box-sizing:border-box; }}
body {{ margin:0; background:var(--bg); color:var(--fg); font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif; }}
main {{ max-width:1240px; margin:0 auto; padding:24px 16px 64px; }}
h1 {{ font-size:28px; margin:0 0 4px; }} h2 {{ font-size:20px; margin:36px 0 10px; }}
p, li {{ max-width:75ch; }} .muted {{ color:var(--muted); }}
.pair {{ display:grid; grid-template-columns:1fr 1fr; gap:14px; }}
@media (max-width:760px) {{ .pair {{ grid-template-columns:1fr; }} }}
figure {{ margin:0; background:var(--card); border:1px solid var(--line); border-radius:10px; padding:10px; }}
figcaption {{ font-size:14px; color:var(--muted); margin-top:6px; }}
video, img {{ width:100%; height:auto; display:block; border-radius:6px; background:#000; }}
.stats {{ display:flex; flex-wrap:wrap; gap:10px; margin:12px 0; }}
.stat {{ background:var(--card); border:1px solid var(--line); border-radius:8px; padding:8px 12px; }}
.stat b {{ display:block; font-size:20px; }}
button {{ font:inherit; padding:8px 14px; border-radius:8px; border:1px solid var(--line); background:var(--card); color:var(--fg); cursor:pointer; }}
.ask {{ border-left:4px solid var(--accent); padding:8px 14px; background:var(--card); border-radius:6px; }}
</style></head><body><main>
<h1>3D village test render</h1>
<p class="muted">Story gpu3d-10 · epic gpu-and-3d-flyover · {html.escape(n.get("date", ""))}. Nothing else in the 3D fly-in is built until you say go.</p>
<div class="ask"><b>Your call:</b> does the village on the right read as a real 3D place built from your painting (cabins that hold their shape as the camera moves), good enough to build the real arrival flight from? Answer "go" or "not right" plus what is wrong.</div>

<h2>Today's clip and the 3D test render, side by side</h2>
<p><button id="play">▶ Play both together</button> <span class="muted">Both are muted. Today's clip is 2.1 s; the test move is 3.0 s.</span></p>
<div class="pair">
<figure><video id="v1" src="today.mp4" muted playsinline controls preload="auto"></video><figcaption>Today: the flat painting warped as a tilted sheet (tools/arrival/render_25d.py). Cabins and pines lean and stretch with the ground.</figcaption></figure>
<figure><video id="v2" src="village3d-test.mp4" muted playsinline controls preload="auto"></video><figcaption>New: real geometry. A slow orbit and descent from the south-west that ends exactly on the painting's camera.</figcaption></figure>
</div>

<h2>Frame contact sheets</h2>
<figure><img src="contact-today.png" alt="Ten frames of today's clip"><figcaption>Today's clip, 10 frames.</figcaption></figure>
<p></p>
<figure><img src="contact-3d.png" alt="Ten frames of the 3D test render"><figcaption>3D test render, 10 frames.</figcaption></figure>

<h2>Close-ups: each cabin from 3 angles</h2>
<figure><img src="closeups.png" alt="Three cabins from three angles"><figcaption>Fronts carry your painting through its own camera. Sides and backs are Gemini paintings made from crops of the same picture. Single images: closeups/.</figcaption></figure>

<h2>The last frame next to the painting</h2>
<figure><img src="last-frame-vs-painting.png" alt="Last frame, painting, difference"><figcaption>The move ends on the painting's camera. Mean difference {n["last_frame_mae_255"]}/255 over the frame.</figcaption></figure>

{kit_section(n.get("kit"))}
<h2>How it was built</h2>
<div class="stats">
<div class="stat"><span class="muted">Camera fit, cabin corners</span><b>{e["corners_rms"]:.2f} px rms · {e["corners_max"]:.2f} px max</b></div>
<div class="stat"><span class="muted">Clearing ellipse fit</span><b>{e["clearing_rms"]:.2f} px rms</b></div>
<div class="stat"><span class="muted">Painting's camera</span><b>{n["fov_deg"]["horizontal"]:.1f}° wide · {n["pitch_deg"]:.1f}° down · {n["camera_height_m"]:.0f} m up</b></div>
<div class="stat"><span class="muted">Render</span><b>{html.escape(n.get("render", ""))}</b></div>
</div>
<ul>{li(n.get("built", []))}</ul>

<h2>Honest read</h2>
<ul>{li(honest)}</ul>
<h2>What would fix the weak parts</h2>
<ul>{li(fixes)}</ul>
</main>
<script>
document.getElementById('play').addEventListener('click', () => {{
  for (const id of ['v1', 'v2']) {{ const v = document.getElementById(id); v.currentTime = 0; v.play(); }}
}});
</script>
</body></html>
"""
    # One self-contained file: every picture and both clips inlined, so the page can be opened or
    # sent on its own. The same files also sit beside it.
    mime = {".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4"}

    def inline(m):
        path = os.path.join(rv, m.group(1))
        ext = os.path.splitext(path)[1]
        if ext not in mime or not os.path.exists(path):
            return m.group(0)
        data = base64.b64encode(open(path, "rb").read()).decode("ascii")
        return f'src="data:{mime[ext]};base64,{data}"'

    page = re.sub(r'src="([^":]+)"', inline, page)
    open(os.path.join(rv, "index.html"), "w").write(page)


if __name__ == "__main__":
    main()
