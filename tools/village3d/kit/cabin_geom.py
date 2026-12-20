"""
Low-poly cabin geometry shared by the fit (fit_cabins.py, plain Python) and the Blender build.

Local frame: u along the gable wall (G1 -> G2), v into the cabin (the gable wall is at v = -b),
z up from the cabin's base. Pure Python (no numpy, no bpy) so both sides can import it.

Parts, each a list of (name, verts, faces, kind):
    walls   4 wall quads, sunk `sink` below the base so no gap shows on sloping snow
    gables  the front and back gable triangles
    roof    two snow slabs (underside, thickness, ends) with eave and gable overhangs
    ridge   a rounded snow cap along the ridge
    extras  chimney, porch deck and steps, door canopy (per cabin, from `extras`)
"""

import math


def roof_points(p):
    a, b, h, hr, ru = p["a"], p["b"], p["h"], p["hr"], p.get("ru", 0.0)
    eo, go, st = p["eo"], p["go"], p["st"]
    sl, sr = hr / max(a + ru, 1e-6), hr / max(a - ru, 1e-6)
    ridge_z = h + hr
    left = (-a - eo, h - eo * sl)
    right = (a + eo, h - eo * sr)
    return ridge_z, left, right, b + go, st


def parts(p):
    a, b, h, hr, ru = p["a"], p["b"], p["h"], p["hr"], p.get("ru", 0.0)
    sink = p.get("sink", 0.6)
    out = []
    # Walls: front (v=-b), right (u=a), back (v=b), left (u=-a). Outward normals, counter-clockwise from outside.
    c = [(-a, -b), (a, -b), (a, b), (-a, b)]
    for i, name in enumerate(("wall_front", "wall_right", "wall_back", "wall_left")):
        (u0, v0), (u1, v1) = c[i], c[(i + 1) % 4]
        verts = [(u0, v0, -sink), (u1, v1, -sink), (u1, v1, h), (u0, v0, h)]
        out.append((name, verts, [(0, 1, 2, 3)], "wall"))
    out.append(("gable_front", [(-a, -b, h), (a, -b, h), (ru, -b, h + hr)], [(0, 1, 2)], "wall"))
    out.append(("gable_back", [(a, b, h), (-a, b, h), (ru, b, h + hr)], [(0, 1, 2)], "wall"))

    ridge_z, (lu, lz), (ru_e, rz), half_len, st = roof_points(p)
    for side, (eu, ez) in (("left", (lu, lz)), ("right", (ru_e, rz))):
        # underside quad then the same raised by the snow thickness
        r0, r1 = (ru, -half_len, ridge_z), (ru, half_len, ridge_z)
        e1, e0 = (eu, half_len, ez), (eu, -half_len, ez)
        under = [r0, r1, e1, e0]
        top = [(x, y, z + st) for x, y, z in under]
        verts = under + top
        # a closed slab (top, underside, eave edge, two ends, ridge edge); the Blender build recalculates
        # outward normals, the fit only needs the outline
        faces = [(4, 5, 6, 7), (0, 3, 2, 1), (3, 7, 6, 2), (0, 4, 7, 3), (1, 2, 6, 5), (0, 1, 5, 4)]
        out.append(("roof_" + side, verts, faces, "roof"))
    # Snow cap on the ridge: a half-round of 6 segments along the ridge.
    cap_r = st * 0.6
    ring = []
    for k in range(7):
        ang = math.pi * k / 6
        ring.append((ru + cap_r * math.cos(ang) * 1.8, ridge_z + st * 0.7 + cap_r * math.sin(ang) * 0.5))
    verts, faces = [], []
    for y in (-half_len, half_len):
        for uu, zz in ring:
            verts.append((uu, y, zz))
    n = len(ring)
    for k in range(n - 1):
        faces.append((k, n + k, n + k + 1, k + 1))
    out.append(("ridge_cap", verts, faces, "roof"))

    for ex in p.get("extras", []):
        out.extend(dormer_part(p, ex) if ex.get("kind") == "dormer" else box_part(ex))
    return out


def roof_top_z(p, u):
    """Height of the snow surface on the roof at local u."""
    a, h, hr, ru, st = p["a"], p["h"], p["hr"], p.get("ru", 0.0), p["st"]
    slope = hr / max(a + ru, 1e-6) if u < ru else hr / max(a - ru, 1e-6)
    return h + hr - abs(u - ru) * slope + st


def dormer_part(p, ex):
    """A small gabled dormer on the -u roof slope: front wall facing -u at ex['u'], centred on ex['v']."""
    u0, v0 = ex["u"], ex["v"]
    hw, depth, wall, gab = ex.get("half_width", 0.7), ex.get("depth", 1.7), ex.get("wall", 0.95), ex.get("gable", 0.55)
    zb = roof_top_z(p, u0) - 0.25
    u1 = u0 + depth
    zt = zb + wall
    verts = [(u0, v0 - hw, zb), (u0, v0 + hw, zb), (u0, v0 + hw, zt), (u0, v0 - hw, zt), (u0, v0, zt + gab),
             (u1, v0 - hw, zb), (u1, v0 + hw, zb), (u1, v0 + hw, zt), (u1, v0 - hw, zt), (u1, v0, zt + gab)]
    faces = [(0, 3, 4, 2, 1)[::-1], (0, 5, 8, 3), (1, 2, 7, 6), (5, 6, 7, 9, 8)[::-1]]
    wallpart = (ex["name"] + "_walls", verts, faces, "wall")
    # snow pillow roof over the dormer, with a little overhang
    o, t = 0.18, 0.28
    r = [(u0 - o, v0, zt + gab + 0.02), (u0 - o, v0 - hw - o, zt - 0.1), (u0 - o, v0 + hw + o, zt - 0.1)]
    rv = [(x, y, z) for x, y, z in r] + [(u1, y, z) for x, y, z in r]
    top = [(x, y, z + t) for x, y, z in rv]
    allv = rv + top  # 0..5 underside, 6..11 top
    rfaces = [(6, 7, 10, 9), (6, 9, 11, 8), (0, 3, 4, 1), (0, 2, 5, 3), (0, 1, 7, 6), (0, 6, 8, 2),
              (1, 4, 10, 7), (2, 8, 11, 5), (3, 5, 11, 9), (3, 9, 10, 4)]
    return [wallpart, (ex["name"] + "_roof", allv, rfaces, "roof")]


def box_part(ex):
    """An axis-aligned box in local cabin coords: {name, kind, min:[u,v,z], max:[u,v,z]}."""
    (u0, v0, z0), (u1, v1, z1) = ex["min"], ex["max"]
    verts = [(u0, v0, z0), (u1, v0, z0), (u1, v1, z0), (u0, v1, z0), (u0, v0, z1), (u1, v0, z1), (u1, v1, z1), (u0, v1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1)]
    return [(ex["name"], verts, faces, ex.get("kind", "wall"))]


def to_world(p, pt):
    """Local (u, v, z) -> world (x, y, z) for a cabin with centre, yaw (deg) and base_z."""
    u, v, z = pt
    yaw = math.radians(p["yaw_deg"])
    c, s = math.cos(yaw), math.sin(yaw)
    return (p["center"][0] + u * c - v * s, p["center"][1] + u * s + v * c, p["base_z"] + z)
