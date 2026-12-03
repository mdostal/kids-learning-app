# Style Bible — Kids Learning App (v2: Tactile 3D Animated-Film Storybook)

_Updated 2026-12-02 after rejecting flat 2D/cardboard-cutout placeholders. Every character, world layer, prop, and UI element follows this standard before passing any review gate in [docs/art-pipeline.md](/pantheon/code/kids-learning-app/docs/art-pipeline.md)._

## Core visual direction

- **Dimensional, never flat:** Feature-film 3D animated storybook look (Pixar / Nintendo / Yoshi's Crafted World / stop-motion plush & vinyl craft). **Zero** flat 2D outlines, **zero** paper-sticker or cardboard-cutout appearance.
- **Tactile materials:** Soft velvety micro-fur, chunky cable-knit yarn, warm wool felt, sculpted fluffy powder snow, rounded warm timber, glossy deep eyes with natural studio catchlights.
- **Lighting & shading:** Warm upper-left key light, subtle golden rim light separating every silhouette from the background, soft cool sky-blue bounce light in shadows, gentle subsurface scattering on ears, cheeks, snowdrifts, and glowing accents.
- **Toddler readability (3–7 years):** Chunky, huggable proportions (~1:1.5 head-to-body), unmistakable silhouette per character (verified via automated silhouette tests using `dostal-tools art clean --silhouette`), big friendly eyes, warm smiling expressions (never angry, never scary), high figure-ground contrast between playable foreground items and softer atmospheric backgrounds.

## Color system

### Characters
Each cast member owns one unmistakable primary hue that stays constant across every season:
- **Guide:** Warm golden honey / ochre (`#F4B85C`) with cozy teal accent (`#4BA3A8`)
- **Friend 1:** Soft sky blue (`#79B8EC`)
- **Friend 2:** Fresh sage / sprout green (`#84BD78`)
- **Friend 3:** Warm lavender-plum (`#A975B4`)
- **Friend 4:** Warm coral-peach (`#EE8A6A`)

### Winter Core Spot sub-palette
- **Snow highlights:** Crisp warm white (`#FBFDFE`)
- **Snow shadows:** Cool periwinkle / ice blue (`#C6DBF0`)
- **Winter sky:** Soft sky blue (`#9CC8EC`) warming toward golden-peach horizon (`#FBE3C2`)
- **Cottage interiors / windows:** Inviting warm amber glow (`#FFCA6A`)
- **Holiday house accents (factual, respectful, separate):**
  - Christmas house: Evergreen pine (`#2E6B47`) + warm golden string lights (`#FFD97A`)
  - Hanukkah house: Deep sapphire blue (`#2C63B8`) + warm gold stars (`#F7C95B`)
  - Kwanzaa house: Woven crimson (`#B9342C`), forest green (`#2C6B3F`), rich black (`#23232A`), and gold (`#E6B445`)

## Technical & production rules

- **Target display:** 2560×1600 native landscape (Google Pixel Tablet, 2× of 1280×800 logical stage). Generate at >= 2× final display scale, then clean and downscale through `dostal-tools` (`art-pipeline/`).
- **Zero baked text or UI** inside generated character, prop, or world art.
- **Clean alpha & atlas prep:** Every sprite and rig part passes `dostal-tools art clean --trim --pad 2 --extrude --check` before entering `public/assets/`.
- **Tooling split:** Generic image/sprite pipeline scripts live in `mdostal/dostal-tools` (`/pantheon/code/dostal-tools/art-pipeline/`); internal project/brand wrappers live in `mdostal/dostal-tools-internal`.
