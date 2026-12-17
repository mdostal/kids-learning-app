/*
 * Build check for the pre-rendered arrival clip (PANT-2665, docs/plan/arrival-clip-and-exit-moments.md §3).
 *
 *   1. the clip is H.264 High@4.0, at most 1.5 MB and 1.8–2.4 s long (ffprobe)
 *   2. its last frame matches landing.webp, the frame the live map shows at the cut:
 *      mean absolute error <= 3/255 and SSIM >= 0.97, skipping a 16 px border (ffmpeg + sharp)
 *
 * Skips with a warning (exit 0) when ffprobe/ffmpeg or the clip is missing, so a machine without
 * ffmpeg, or a branch before the render landed, can still build. Any real mismatch fails the build.
 *
 *   node scripts/arrival-check.mjs [dir]     dir defaults to public/assets/lantern/arrival
 */
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIMITS = {
  maxBytes: 1.5 * 1024 * 1024,
  minS: 1.8,
  maxS: 2.4,
  profile: 'High',
  level: 40,
  maxMae: 3,
  minSsim: 0.97,
  border: 16,
};

/** Problems with the stream ffprobe reported; empty when it passes. */
export function probeProblems({ codec, profile, level, duration, bytes }) {
  const out = [];
  if (codec !== 'h264') out.push(`codec ${codec}, want h264`);
  if (profile !== LIMITS.profile) out.push(`profile ${profile}, want ${LIMITS.profile}`);
  if (level !== LIMITS.level) out.push(`level ${level / 10}, want ${LIMITS.level / 10}`);
  if (!(duration >= LIMITS.minS && duration <= LIMITS.maxS)) out.push(`duration ${duration}s, want ${LIMITS.minS}–${LIMITS.maxS}s`);
  if (bytes > LIMITS.maxBytes) out.push(`${(bytes / 1048576).toFixed(2)} MB, want <= 1.5 MB`);
  return out;
}

/** Rec. 601 luma of the pixels inside a `border` px margin, as a { w, h, v } grid. */
function inner({ width, height, data }, border) {
  const w = Math.max(0, width - 2 * border);
  const h = Math.max(0, height - 2 * border);
  const v = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y + border) * width + x + border) * 4;
      v[y * w + x] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
  return { w, h, v };
}

/** Mean absolute difference per RGB channel (0..255) over the pixels inside the border. */
export function mae(a, b, border = LIMITS.border) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`size ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  let sum = 0;
  let n = 0;
  for (let y = border; y < a.height - border; y++)
    for (let x = border; x < a.width - border; x++) {
      const i = (y * a.width + x) * 4;
      sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
      n += 3;
    }
  return n ? sum / n : 0;
}

/** Mean SSIM of luma over 8×8 windows (step 4) inside the border. */
export function ssim(a, b, border = LIMITS.border) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`size ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  const A = inner(a, border);
  const B = inner(b, border);
  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  let total = 0;
  let windows = 0;
  for (let y = 0; y + 8 <= A.h; y += 4)
    for (let x = 0; x + 8 <= A.w; x += 4) {
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const p = A.v[(y + j) * A.w + x + i];
          const q = B.v[(y + j) * B.w + x + i];
          sa += p;
          sb += q;
          saa += p * p;
          sbb += q * q;
          sab += p * q;
        }
      const ma = sa / 64;
      const mb = sb / 64;
      const va = saa / 64 - ma * ma;
      const vb = sbb / 64 - mb * mb;
      const cov = sab / 64 - ma * mb;
      total += ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2));
      windows++;
    }
  return windows ? total / windows : 1;
}

function has(bin) {
  try {
    execFileSync(bin, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function probe(clip) {
  const json = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,profile,level,width,height:format=duration', '-of', 'json', clip], { encoding: 'utf8' });
  const { streams, format } = JSON.parse(json);
  const s = streams[0] ?? {};
  return { codec: s.codec_name, profile: s.profile, level: s.level, width: s.width, height: s.height, duration: Number(format.duration), bytes: statSync(clip).size };
}

/** The clip's last decoded frame as RGBA. */
function lastFrame(clip, width, height) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-sseof', '-0.1', '-i', clip, '-update', '1', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: width * height * 4 * 4 });
  return { width, height, data: raw.subarray(raw.length - width * height * 4) };
}

async function main(dir) {
  const warn = (m) => console.warn(`arrival-check: SKIPPED, ${m}`);
  const clip = join(dir, 'lantern-hollow.mp4');
  const landing = join(dir, 'landing.webp');
  if (!existsSync(clip)) return warn(`no clip at ${clip} (render it with tools/arrival/; Rich devices use the Lite path until then)`);
  if (!has('ffprobe') || !has('ffmpeg')) return warn('ffprobe/ffmpeg not installed');

  const info = probe(clip);
  const problems = probeProblems(info);
  if (existsSync(landing)) {
    const { default: sharp } = await import('sharp');
    const ref = await sharp(landing).resize(info.width, info.height, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const want = { width: ref.info.width, height: ref.info.height, data: ref.data };
    const got = lastFrame(clip, info.width, info.height);
    const e = mae(got, want);
    const s = ssim(got, want);
    if (e > LIMITS.maxMae) problems.push(`last frame MAE ${e.toFixed(2)}/255, want <= ${LIMITS.maxMae}`);
    if (s < LIMITS.minSsim) problems.push(`last frame SSIM ${s.toFixed(4)}, want >= ${LIMITS.minSsim}`);
    console.log(`arrival-check: last frame MAE ${e.toFixed(2)}/255, SSIM ${s.toFixed(4)}`);
  } else {
    problems.push(`no landing frame at ${landing}`);
  }
  if (problems.length) {
    console.error(`arrival-check: FAILED\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`arrival-check: ok (${info.profile}@${info.level / 10}, ${(info.bytes / 1048576).toFixed(2)} MB, ${info.duration.toFixed(2)} s)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv[2] ?? 'public/assets/lantern/arrival');
}
