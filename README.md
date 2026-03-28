# AdventureLit

AdventureLit is a Capacitor app scaffold for iOS and Android that presents branching literature-inspired stories from XML modules.

## Structure

- `www/`: source web app, styles, and XML content
- `www/content/modules.xml`: library manifest
- `www/content/poe/*.xml`: example Poe modules
- `scripts/build.mjs`: copies the web app into `dist/` for Capacitor

## Content format

Each module is a standalone XML file with:

- `<story>` metadata such as `id`, `title`, `author`, `start`, and `cover`
- `<scene>` nodes with `id`, `title`, `art`, and one or more `<text>` blocks
- `<choice>` nodes that point to another scene via `to`

You can swap text, art paths, module titles, and branching paths by editing XML instead of changing JavaScript.

## Commands

```bash
npm install
npm run build
npx cap add ios
npx cap add android
npm run sync
```
