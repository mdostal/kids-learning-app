#!/usr/bin/env node
// Fill an App Store listing from a JSON file through the App Store Connect API.
//
//   node asc-listing.mjs listing.json status        what Apple has now
//   node asc-listing.mjs listing.json text          name, subtitle, description, keywords, URLs, categories
//   node asc-listing.mjs listing.json screenshots   replace the screenshot set with the PNGs in screenshotDir
//
// Each step can be run again; it reads what exists first. Needs ASC_KEY_PATH,
// ASC_KEY_ID and ASC_ISSUER_ID (see asc.mjs). The app record itself has to be
// made in the App Store Connect website first: Apple's API cannot create apps.
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const { ASC_KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
const [listingPath, step = 'status'] = process.argv.slice(2);
if (!ASC_KEY_PATH || !ASC_KEY_ID || !ASC_ISSUER_ID || !listingPath) {
  console.error('usage: ASC_KEY_PATH=… ASC_KEY_ID=… ASC_ISSUER_ID=… asc-listing.mjs <listing.json> <status|text|screenshots>');
  process.exit(2);
}
const listing = JSON.parse(readFileSync(listingPath, 'utf8'));
const b64url = (input) => Buffer.from(input).toString('base64url');

function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), {
    key: createPrivateKey(readFileSync(ASC_KEY_PATH)),
    dsaEncoding: 'ieee-p1363',
  });
  return `${head}.${body}.${b64url(sig)}`;
}

async function api(method, path, body) {
  const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const why = (json.errors || []).map((e) => `${e.code}: ${e.detail}`).join(' | ');
    throw new Error(`${method} ${path} -> ${response.status} ${why}`);
  }
  return json;
}

async function ids() {
  const apps = await api('GET', `/v1/apps?filter[bundleId]=${listing.bundleId}`);
  const app = apps.data.find((a) => a.attributes.bundleId === listing.bundleId);
  if (!app) throw new Error(`No app record for ${listing.bundleId} yet. Create it in App Store Connect first.`);
  const infos = await api('GET', `/v1/apps/${app.id}/appInfos`);
  const info = infos.data[0];
  const infoLocs = await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`);
  const infoLoc = infoLocs.data.find((l) => l.attributes.locale === listing.locale);
  const versions = await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`);
  const version = versions.data[0];
  let versionLoc;
  if (version) {
    const locs = await api('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
    versionLoc = locs.data.find((l) => l.attributes.locale === listing.locale);
  }
  return { app, info, infoLoc, version, versionLoc };
}

async function status() {
  const { app, info, infoLoc, version, versionLoc } = await ids();
  console.log('app', app.id, app.attributes.name, app.attributes.sku);
  console.log('info', info.id, JSON.stringify(info.attributes));
  console.log('info text', infoLoc && JSON.stringify(infoLoc.attributes));
  console.log('version', version && `${version.id} ${JSON.stringify(version.attributes)}`);
  if (versionLoc) {
    const a = versionLoc.attributes;
    console.log('version text', JSON.stringify({ ...a, description: `${(a.description || '').length} chars` }));
    const sets = await api('GET', `/v1/appStoreVersionLocalizations/${versionLoc.id}/appScreenshotSets?include=appScreenshots`);
    for (const set of sets.data) {
      const shots = (sets.included || []).filter((s) => s.type === 'appScreenshots');
      console.log('screenshots', set.attributes.screenshotDisplayType, shots.map((s) => `${s.attributes.fileName}:${s.attributes.assetDeliveryState?.state}`).join(', '));
    }
  }
}

async function text() {
  const { info, infoLoc, version, versionLoc } = await ids();
  await api('PATCH', `/v1/appInfoLocalizations/${infoLoc.id}`, {
    data: {
      type: 'appInfoLocalizations',
      id: infoLoc.id,
      attributes: { name: listing.name, subtitle: listing.subtitle, privacyPolicyUrl: listing.privacyPolicyUrl },
    },
  });
  console.log('name, subtitle, privacy policy set');
  const category = (id) => ({ data: { type: 'appCategories', id } });
  await api('PATCH', `/v1/appInfos/${info.id}`, {
    data: {
      type: 'appInfos',
      id: info.id,
      relationships: {
        primaryCategory: category(listing.primaryCategory),
        secondaryCategory: category(listing.secondaryCategory),
        secondarySubcategoryOne: category(listing.secondarySubcategoryOne),
      },
    },
  });
  console.log('categories set');
  await api('PATCH', `/v1/appStoreVersions/${version.id}`, {
    data: {
      type: 'appStoreVersions',
      id: version.id,
      attributes: { versionString: listing.versionString, copyright: listing.copyright },
    },
  });
  await api('PATCH', `/v1/appStoreVersionLocalizations/${versionLoc.id}`, {
    data: {
      type: 'appStoreVersionLocalizations',
      id: versionLoc.id,
      attributes: {
        description: listing.description,
        keywords: listing.keywords,
        promotionalText: listing.promotionalText,
        supportUrl: listing.supportUrl,
        marketingUrl: listing.marketingUrl,
      },
    },
  });
  console.log('version number, copyright, description, keywords, promotional text, URLs set');
}

async function screenshots() {
  const { versionLoc } = await ids();
  const sets = await api('GET', `/v1/appStoreVersionLocalizations/${versionLoc.id}/appScreenshotSets`);
  let set = sets.data.find((s) => s.attributes.screenshotDisplayType === listing.screenshotDisplayType);
  if (set) {
    const old = await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots`);
    for (const shot of old.data) await api('DELETE', `/v1/appScreenshots/${shot.id}`);
    if (old.data.length) console.log(`removed ${old.data.length} old screenshots`);
  } else {
    const made = await api('POST', '/v1/appScreenshotSets', {
      data: {
        type: 'appScreenshotSets',
        attributes: { screenshotDisplayType: listing.screenshotDisplayType },
        relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: versionLoc.id } } },
      },
    });
    set = made.data;
  }
  const files = readdirSync(listing.screenshotDir).filter((f) => f.endsWith('.png')).sort();
  for (const fileName of files) {
    const path = join(listing.screenshotDir, fileName);
    const bytes = readFileSync(path);
    const made = await api('POST', '/v1/appScreenshots', {
      data: {
        type: 'appScreenshots',
        attributes: { fileName, fileSize: statSync(path).size },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } },
      },
    });
    for (const op of made.data.attributes.uploadOperations) {
      const put = await fetch(op.url, {
        method: op.method,
        headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])),
        body: bytes.subarray(op.offset, op.offset + op.length),
      });
      if (!put.ok) throw new Error(`upload of ${fileName} failed: ${put.status}`);
    }
    await api('PATCH', `/v1/appScreenshots/${made.data.id}`, {
      data: {
        type: 'appScreenshots',
        id: made.data.id,
        attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(bytes).digest('hex') },
      },
    });
    console.log('uploaded', fileName);
  }
}

await { status, text, screenshots }[step]();
