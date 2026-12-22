"""The sled's rigid pose on the reconstructed hill, shared by kit and proofs."""
from mathutils import Matrix, Vector
import numpy as np

from .build_sled import P, local


def path(t):
    # Quadratic through the three map picks, with the middle at t = 1/2.
    return (98 + t*(311 - 34*t), 452 + t*(198 - 12*t))


def pose(proj, height, t):
    def hit(uv):
        u, v = uv
        ray = proj.R.transposed() @ Vector(((u-proj.W/2)/proj.f, (v-proj.H/2)/proj.f, 1))
        lo, hi = 40, 160
        for _ in range(24):
            mid = (lo + hi) / 2
            p = proj.C + ray * mid
            if p.z > height(p.x, p.y):
                lo = mid
            else:
                hi = mid
        return p

    centre = hit(path(t))
    forward = (hit(path(t+.04)) - hit(path(t-.04))).normalized()
    world_up = Vector((0, 0, 1))
    lateral = world_up.cross(forward).normalized()
    # Fit both skis together. A point tangent makes the ends float over the crest.
    samples = []
    for x in np.linspace(P["tail"]+5, P["front_leg"], 7):
        for side in (-1, 1):
            p = local(x, side*P["runner_spacing"]/2, 0)
            q = centre + forward*p.x + lateral*p.y
            samples.append((q.x-centre.x, q.y-centre.y, height(q.x, q.y)-centre.z))
    dx, dy, dz = np.array(samples).T
    a, b, offset = np.linalg.lstsq(np.c_[dx, dy, np.ones(len(dx))], dz, rcond=None)[0]
    up = Vector((-a, -b, 1)).normalized()
    left = up.cross(forward).normalized()
    m = Matrix((left.cross(up), left, up)).transposed().to_4x4()
    centre.z += offset
    m.translation = centre
    return m
