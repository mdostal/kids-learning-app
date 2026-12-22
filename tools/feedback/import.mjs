#!/usr/bin/env node
/*
 * Reusable playtest feedback importer (`npm run feedback:import`).
 *
 * Takes one or more JSON bundles exported from Ramble Hollow's in-game Feedback Mode
 * (1 individual issue or hundreds of issues), unpacks every mini-screenshot to disk,
 * writes a grouped `index.md` + visual `index.html`, and optionally creates ONE
 * individual Multica ticket (with screenshot attached) or GitHub issue per item.
 *
 * Usage:
 *   npm run feedback:import -- <file-or-dir>... [options]
 *
 * Options:
 *   --out <dir>         Output directory (default: /pantheon/scratch/kids-learning-app/feedback/<stamp>)
 *   --multica           Create one individual Multica issue per feedback item (with screenshot attached)
 *   --project <uuid>    Multica project ID (default: 73adc031-7a91-4c69-9dd6-60a554c4a527)
 *   --parent <id>       Optional Multica parent issue (e.g. PANT-1768)
 *   --status <status>   Multica status for created issues (default: backlog; or todo)
 *   --github            Create one individual GitHub issue per feedback item
 *   --repo <owner/name> GitHub repo (default: mdostal/kids-learning-app)
 *   --dry-run           Unpack & print planned Multica/GitHub creations without calling CLIs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_MULTICA_PROJECT = '73adc031-7a91-4c69-9dd6-60a554c4a527';
export const DEFAULT_GITHUB_REPO = 'mdostal/kids-learning-app';

const CATEGORY_LABEL = {
  visual: 'Visual',
  bug: 'Bug',
  gameplay: 'Gameplay',
  audio: 'Audio',
  ui: 'UI / Copy',
  idea: 'Idea',
};

const SEVERITY_LABEL = {
  minor: 'Minor',
  major: 'Major',
  blocker: 'Blocker',
};

export function severityToPriority(severity) {
  if (severity === 'blocker') return 'urgent';
  if (severity === 'major') return 'high';
  return 'medium';
}

export function itemLocation(ctx = {}) {
  const parts = [];
  if (ctx.activity && ctx.activity !== 'none') {
    parts.push(ctx.world && ctx.world !== 'none' ? `${ctx.world}/${ctx.activity}` : ctx.activity);
  } else if (ctx.village && ctx.village !== 'none') {
    parts.push(ctx.villageSpot && ctx.villageSpot !== 'none' ? `${ctx.village} (${ctx.villageSpot})` : ctx.village);
  } else if (ctx.world && ctx.world !== 'none') {
    parts.push(ctx.zone && ctx.zone !== 'none' ? `${ctx.world} · ${ctx.zone}` : ctx.world);
  } else {
    parts.push(ctx.scene || 'unknown');
  }
  if (ctx.worldTile && ctx.worldTile !== 'none' && (!ctx.activity || ctx.activity === 'none')) {
    parts.push(ctx.worldTile);
  }
  return parts.join(' · ');
}

export function itemTitle(item) {
  const cat = CATEGORY_LABEL[item.category] ?? item.category ?? 'Feedback';
  const loc = itemLocation(item.context);
  const firstLine = String(item.comment ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
  const summary = firstLine ? (firstLine.length > 72 ? `${firstLine.slice(0, 71)}…` : firstLine) : 'Screenshot note (no comment yet)';
  return `[${cat}][${loc}] ${summary}`;
}

export function parseBundle(rawText, sourceName = '<input>') {
  let data;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Invalid JSON in ${sourceName}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
  const items = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(items)) {
    throw new Error(`Expected a feedback bundle with an "items" array in ${sourceName}`);
  }
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || typeof item.context !== 'object') {
      throw new Error(`Malformed feedback item in ${sourceName}`);
    }
  }
  return {
    version: data?.version ?? 1,
    exportedAt: data?.exportedAt ?? new Date().toISOString(),
    build: data?.build ?? 'unknown',
    items,
  };
}

/** Decode a `data:image/<fmt>;base64,...` URL into `{ ext, bytes }`, or null if absent/invalid. */
export function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  return { ext, bytes: Buffer.from(m[2].replace(/\s+/g, ''), 'base64') };
}

export function formatIssueBody(item, imagePath) {
  const ctx = item.context ?? {};
  const loc = itemLocation(ctx);
  const lines = [
    `Playtest feedback captured in-game (\`${item.id}\`).`,
    '',
    '### Comment',
    '',
    String(item.comment ?? '').trim() || '_(no comment written — see attached screenshot)_',
    '',
    '### Context',
    '',
    `- **Location:** \`${loc}\` (scene: \`${ctx.scene ?? 'unknown'}\`)`,
    `- **Category:** ${CATEGORY_LABEL[item.category] ?? item.category} · **Severity:** ${SEVERITY_LABEL[item.severity] ?? item.severity}`,
    `- **Build:** \`${ctx.build ?? 'unknown'}\` · **Renderer:** \`${ctx.renderer ?? 'unknown'}\` · **Viewport:** \`${ctx.viewport ?? 'unknown'}\`${ctx.dpr ? ` @${ctx.dpr}x` : ''}`,
    `- **URL:** \`${ctx.url ?? ''}\``,
    `- **Captured:** ${item.createdAt ?? 'unknown'}`,
  ];
  if (ctx.mode) lines.push(`- **Mode:** \`${ctx.mode}\`${ctx.look ? ` · **Look:** \`${ctx.look}\`` : ''}${ctx.view ? ` · **View:** \`${ctx.view}\`` : ''}`);
  if (ctx.muted || ctx.music) lines.push(`- **Audio:** muted=\`${ctx.muted ?? '?'}\` music=\`${ctx.music ?? '?'}\``);
  if (imagePath) lines.push(`- **Local screenshot:** \`${imagePath}\``);
  if (Array.isArray(ctx.recentErrors) && ctx.recentErrors.length > 0) {
    lines.push('', '### Recent console/page errors', '', ...ctx.recentErrors.map((e) => `- \`${e}\``));
  }
  return lines.join('\n');
}

export function buildMulticaArgs(item, imagePath, opts) {
  const args = [
    'issue',
    'create',
    '--project',
    opts.project ?? DEFAULT_MULTICA_PROJECT,
    '--status',
    opts.status ?? 'backlog',
    '--priority',
    severityToPriority(item.severity),
    '--title',
    itemTitle(item),
    '--description-stdin',
    '--output',
    'json',
  ];
  if (opts.parent) args.push('--parent', opts.parent);
  if (imagePath) args.push('--allow-external-file', '--attachment', imagePath);
  return args;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Collect all `.json` bundle paths from CLI file/directory arguments. */
export function collectInputFiles(inputs) {
  const files = [];
  for (const raw of inputs) {
    const abs = resolve(raw);
    const st = statSync(abs);
    if (st.isDirectory()) {
      for (const name of readdirSync(abs).sort()) {
        if (name.endsWith('.json') && name !== 'imported-ids.json' && name !== 'issues.json') {
          files.push(join(abs, name));
        }
      }
    } else {
      files.push(abs);
    }
  }
  return files;
}

/**
 * Unpack one or more bundles into `outDir` (images/, index.md, index.html, issues.json).
 * Deduplicates by `item.id` so overlapping exports are safe.
 */
export function unpackBundles(bundleFiles, outDir) {
  const imagesDir = join(outDir, 'images');
  mkdirSync(imagesDir, { recursive: true });

  const byId = new Map();
  for (const file of bundleFiles) {
    const bundle = parseBundle(readFileSync(file, 'utf8'), file);
    for (const item of bundle.items) {
      if (!byId.has(item.id)) byId.set(item.id, item);
    }
  }

  const items = [...byId.values()].sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
  const records = items.map((item, i) => {
    const num = String(i + 1).padStart(3, '0');
    const decoded = decodeDataUrl(item.screenshot);
    let imagePath = null;
    let relImage = null;
    if (decoded) {
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${num}-${safeId}.${decoded.ext}`;
      imagePath = join(imagesDir, fileName);
      relImage = `images/${fileName}`;
      writeFileSync(imagePath, decoded.bytes);
    }
    return {
      index: i + 1,
      item,
      title: itemTitle(item),
      location: itemLocation(item.context),
      imagePath,
      relImage,
      body: formatIssueBody(item, imagePath),
    };
  });

  // Group by location for index.md
  const groups = new Map();
  for (const rec of records) {
    const list = groups.get(rec.location) ?? [];
    list.push(rec);
    groups.set(rec.location, list);
  }

  const md = [
    `# Ramble Hollow Playtest Feedback (${records.length} items)`,
    '',
    `Unpacked from ${bundleFiles.length} bundle file(s) into \`${outDir}\`.`,
    '',
    '## Summary by location',
    '',
    '| Location | Count | Blockers | Major |',
    '| --- | ---: | ---: | ---: |',
    ...[...groups.entries()].map(([loc, list]) => {
      const blk = list.filter((r) => r.item.severity === 'blocker').length;
      const maj = list.filter((r) => r.item.severity === 'major').length;
      return `| \`${loc}\` | ${list.length} | ${blk} | ${maj} |`;
    }),
    '',
  ];
  for (const [loc, list] of groups.entries()) {
    md.push(`## ${loc} (${list.length})`, '');
    for (const rec of list) {
      md.push(`### #${rec.index} ${rec.title}`, '');
      if (rec.imagePath) md.push(`![Screenshot #${rec.index}](${rec.imagePath})`, '');
      md.push(rec.body, '');
    }
  }
  writeFileSync(join(outDir, 'index.md'), md.join('\n'));

  const htmlCards = records
    .map(
      (r) => `<article class="card">
  ${r.relImage ? `<img src="${escapeHtml(r.relImage)}" alt="Screenshot #${r.index}" loading="lazy" />` : '<div class="no-img">No screenshot</div>'}
  <div class="body">
    <div class="title">#${r.index} ${escapeHtml(r.title)}</div>
    <p>${escapeHtml(r.item.comment || '(no comment)')}</p>
    <div class="meta">${escapeHtml(r.location)} · ${escapeHtml(r.item.severity)} · build ${escapeHtml(r.item.context?.build ?? '?')}</div>
  </div>
</article>`,
    )
    .join('\n');
  writeFileSync(
    join(outDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Feedback (${records.length})</title>
<style>body{font:15px/1.4 system-ui,sans-serif;margin:0;background:#f7f2e7;color:#223047}header{background:#2b3a55;color:#fff6e3;padding:14px 20px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px;padding:18px;max-width:1280px;margin:0 auto}.card{background:#fff;border:2px solid #d9ccb2;border-radius:12px;overflow:hidden}.card img{width:100%;display:block;background:#1e283b}.body{padding:12px}.title{font-weight:700;margin-bottom:6px}.meta{font-size:12px;opacity:.7}</style>
</head><body><header><h1>Ramble Hollow Playtest Feedback — ${records.length} items</h1></header><main>${htmlCards}</main></body></html>\n`,
  );

  writeFileSync(
    join(outDir, 'issues.json'),
    JSON.stringify(
      records.map(({ index, item, title, location, imagePath }) => ({
        index,
        id: item.id,
        title,
        location,
        category: item.category,
        severity: item.severity,
        priority: severityToPriority(item.severity),
        comment: item.comment,
        createdAt: item.createdAt,
        context: item.context,
        imagePath,
      })),
      null,
      2,
    ),
  );

  return records;
}

function parseCliArgs(argv) {
  const inputs = [];
  const opts = {
    out: null,
    multica: false,
    project: DEFAULT_MULTICA_PROJECT,
    parent: null,
    status: 'backlog',
    github: false,
    repo: DEFAULT_GITHUB_REPO,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') opts.out = argv[++i];
    else if (a === '--multica') opts.multica = true;
    else if (a === '--project') opts.project = argv[++i];
    else if (a === '--parent') opts.parent = argv[++i];
    else if (a === '--status') opts.status = argv[++i];
    else if (a === '--github') opts.github = true;
    else if (a === '--repo') opts.repo = argv[++i];
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '-h' || a === '--help') {
      console.log(`Usage: npm run feedback:import -- <file-or-dir>... [--out <dir>] [--multica] [--parent PANT-1768] [--status backlog|todo] [--github] [--dry-run]`);
      process.exit(0);
    } else if (a.startsWith('-')) {
      throw new Error(`Unknown flag: ${a}`);
    } else {
      inputs.push(a);
    }
  }
  return { inputs, opts };
}

function main() {
  const { inputs, opts } = parseCliArgs(process.argv.slice(2));
  if (inputs.length === 0) {
    console.error('Provide at least one exported feedback JSON file or directory.');
    process.exit(1);
  }
  const files = collectInputFiles(inputs);
  if (files.length === 0) {
    console.error('No feedback JSON files found.');
    process.exit(1);
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const outDir = resolve(opts.out ?? `/pantheon/scratch/kids-learning-app/feedback/${stamp}`);
  const records = unpackBundles(files, outDir);
  console.log(`Unpacked ${records.length} feedback item(s) to ${outDir}`);
  console.log(`  Markdown: ${join(outDir, 'index.md')}`);
  console.log(`  Gallery:  ${join(outDir, 'index.html')}`);

  const ledgerPath = join(outDir, 'imported-ids.json');
  const ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : { multica: {}, github: {} };

  if (opts.multica) {
    const bin = existsSync('/home/mdostal/.local/bin/multica') ? '/home/mdostal/.local/bin/multica' : 'multica';
    let created = 0;
    let skipped = 0;
    for (const rec of records) {
      if (ledger.multica[rec.item.id]) {
        skipped += 1;
        continue;
      }
      const args = buildMulticaArgs(rec.item, rec.imagePath, opts);
      if (opts.dryRun) {
        console.log(`[dry-run multica] ${rec.title} (attachment=${rec.imagePath ?? 'none'})`);
        continue;
      }
      const res = spawnSync(bin, args, { input: rec.body, encoding: 'utf8' });
      if (res.status !== 0) {
        console.error(`Failed creating Multica issue for ${rec.item.id}: ${res.stderr}`);
        process.exitCode = 1;
        break;
      }
      let key = rec.item.id;
      try {
        const parsed = JSON.parse(res.stdout);
        key = parsed.identifier ?? parsed.issue?.identifier ?? key;
      } catch {
        // Keep fallback key.
      }
      ledger.multica[rec.item.id] = key;
      writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
      created += 1;
      console.log(`Created ${key}: ${rec.title}`);
    }
    console.log(`Multica import done: ${created} created, ${skipped} already imported.`);
  }

  if (opts.github) {
    let created = 0;
    let skipped = 0;
    for (const rec of records) {
      if (ledger.github[rec.item.id]) {
        skipped += 1;
        continue;
      }
      const args = ['issue', 'create', '--repo', opts.repo, '--title', rec.title, '--body-file', '-'];
      if (opts.dryRun) {
        console.log(`[dry-run github] ${rec.title}`);
        continue;
      }
      const res = spawnSync('gh', args, { input: rec.body, encoding: 'utf8' });
      if (res.status !== 0) {
        console.error(`Failed creating GitHub issue for ${rec.item.id}: ${res.stderr}`);
        process.exitCode = 1;
        break;
      }
      ledger.github[rec.item.id] = res.stdout.trim();
      writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
      created += 1;
      console.log(`Created ${res.stdout.trim()}: ${rec.title}`);
    }
    console.log(`GitHub import done: ${created} created, ${skipped} already imported.`);
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main();
}
