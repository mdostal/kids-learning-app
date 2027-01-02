/**
 * Plain text for the gated Device tab. Art sources: docs/art, art metadata,
 * public/assets/lantern/manifest.json, tools/arrival and scripts/build_brand_icons.py.
 * Audio sources: content/music.json, content/voice, docs/voice-studio.md and docs/sources.md.
 * Notices: LICENSE and the installed packages' licence files, including Phaser's
 * embedded matter-js/lib/license.js and geom/polygon/{Earcut,Simplify}.js.
 */
const DRIFTY = '— Copyright (c) 2017-present Drifty Co.';

/**
 * The Capacitor notice. Each app names only the parts that are inside it (the iPad app holds no
 * Android code and must not name Android: Apple's guideline 2.3.10); the browser lists all three.
 */
const CAPACITOR_NOTICE = {
  web: `@capacitor/core, @capacitor/android and @capacitor/ios ${DRIFTY}`,
  android: `@capacitor/core and @capacitor/android ${DRIFTY}`,
  ios: `@capacitor/core and @capacitor/ios ${DRIFTY}`,
} as const;

export const CREDITS = {
  title: 'Credits and licences',
  sections: [
    {
      heading: 'Ramble Hollow',
      paragraphs: [
        'Copyright (c) 2026 Mathew Dostal and Ramble Hollow Contributors',
        'The characters, pictures and handwriting strokes were made for this game. The village, plush friends and stickers were painted with Gemini image models. The opening flight was made in Blender. Menus use fonts on your device.',
        'The guide narration is synthetic: Leda was generated with Google Cloud Text-to-Speech (Chirp 3 HD), and the Kore sample with Gemini speech synthesis. The founder separately recorded phonics sounds, not the guide narration. Your device can read other lines aloud.',
        'The village, shore and indoor music was made for Ramble Hollow with Lyria 3. The game makes sound effects and musical notes in code.',
      ],
    },
    {
      heading: 'Software under the MIT License',
      paragraphs: [
        'Ramble Hollow software — Copyright (c) 2026 Mathew Dostal and Ramble Hollow Contributors',
        'Phaser (phaser) — Copyright (c) 2024 Richard Davey, Phaser Studio Inc.',
        'eventemitter3 — Copyright (c) 2014 Arnout Kazemier',
        'Matter.js — Copyright (c) Liam Brummitt and contributors.',
        'Topological sort in Matter.js — Copyright (c) Minko Gechev (MIT license)',
        'Zod (zod) — Copyright (c) 2025 Colin McDonnell',
        CAPACITOR_NOTICE.web,
        '@capacitor-community/text-to-speech — Copyright (c) 2021 Robin Genz',
        '@capacitor/preferences — Copyright 2020-present Ionic',
        'Vite preload helpers — Copyright (c) 2019-present, VoidZero Inc. and Vite contributors',
        'Rolldown runtime — Copyright (c) 2024-present VoidZero Inc. & Contributors',
        'workbox-core, workbox-precaching, workbox-routing and workbox-strategies — Copyright 2018 Google LLC',
      ],
    },
    {
      heading: 'MIT License',
      paragraphs: [
        'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
        'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
        'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      ],
    },
    {
      heading: 'Other contributions to Matter.js',
      paragraphs: [
        'SVG path conversion — Copyright (c) Gavin Kistner',
        'Convexity test — Copyright (c) Paul Bourke (use permitted)',
      ],
    },
    {
      heading: 'Earcut — ISC License',
      paragraphs: [
        'Copyright (c) 2016, Mapbox',
        'Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.',
        'THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.',
      ],
    },
    {
      heading: 'Simplify.js — BSD 2-Clause License',
      paragraphs: [
        'Copyright (c) 2017, Vladimir Agafonkin All rights reserved.',
        'Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:',
        '1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.',
        '2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.',
        'THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.',
      ],
    },
  ],
} as const;

export interface CreditsSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

/** The credits as one place shows them: all of it in a browser, and in each app that app's own parts. */
export function creditsFor(platform: 'web' | 'android' | 'ios'): readonly CreditsSection[] {
  return CREDITS.sections.map(({ heading, paragraphs }) => ({
    heading,
    paragraphs: paragraphs.map((line) => (line === CAPACITOR_NOTICE.web ? CAPACITOR_NOTICE[platform] : line)),
  }));
}
