<h1 align="center">dsi-portfolio</h1>

<p align="center"><b>My portfolio, as my wine-red Nintendo DSi XL.</b> It boots like the real one, the carts swap in and out, and the top screen shows my actual DSi camera roll.</p>

<p align="center">
  <a href="https://anushaisawesome.vercel.app"><img src="https://img.shields.io/badge/Open_the_site-anushaisawesome.vercel.app-f0388c?style=for-the-badge" alt="Open the site" height="44"></a>
</p>
<p align="center">
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#run-it">Run it</a> &nbsp;·&nbsp;
  <a href="#assets">Assets</a>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/three.js-r187-049ef4?logo=threedotjs" alt="three.js">
  <img src="https://img.shields.io/badge/React_Three_Fiber-9-61dafb?logo=react" alt="React Three Fiber">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT">
</p>

<p align="center">
  <img src="docs/dsi.png" width="420" alt="The site: a wine-red DSi XL showing the menu, with a photo of the London skyline on the top screen">
</p>

Press power and the DS flips round, an R4 clicks into the slot on the back, and it spins to face you and boots. From the menu you open my projects, my writing and my photos the same way you'd open apps on a DSi. Every sound is the console's own, and the boot and menu animations are timed frame by frame against a real DSi.

## How it works

The DS is a 3D model (a placeholder for now; my Blender model will replace it) drawn with three.js. Its two screens are 256×192 canvases, the DSi's real resolution, so everything on them is drawn pixel for pixel and then mapped onto the model.

A custom LCD shader makes those pixels look like a screen instead of a texture: it draws the red, green and blue subpixels, the gaps between pixels, the colour shift a TN panel gets when you tilt it, and the faint rainbow the pixel grid throws off under light. The glare sits on a separate glossy layer on top.

The menu's timings come from the source of [TWiLight Menu++](https://github.com/DS-Homebrew/TWiLightMenu), the open-source DSi menu replacement, and I checked them against a capture of the real DSi menu.

## Features

### Boot
- The real boot logo (111 frames at 50 fps), with the jingle starting on frame 26 like the console
- The health and safety screen, then a 25-frame fade to white when you tap

### Menu
- Icons drop in with the DSi's bounce (gravity 0.375, three bounces), in one of four random orders each boot
- The START frame disappears while you scroll and pops back with its sound when you land
- Opening an app plays the 12-dot launch animation before it fades to white
- Each app has its own music: menu, Camera, System Settings, Flipnote

### Cartridges
- **R4**: everything I've made (textured with photos of my actual R4)
- **anulog**: the suit and my visualisers
- **Brain Training**: my research
- Tap one under the DS: it spins to the back, the old card ejects, the new one clicks in (push click, then lock click, recorded from a real DS)

### Screen
- Subpixels, viewing-angle colour shift and glare on both screens
- Scroll to zoom in until you can see the pixel grid

### Apps
- **Camera**: a working photobooth. Uses your webcam in the DSi's 15-bit colour, with the real frames (yes, the Mario hat), drawing and stamps. Photos save to your device and are never uploaded
- **PictoChat**: my guestbook. Draw on the bottom screen and press SEND (for now messages stay on your device)
- **Flipnote**: my build logs as flipbooks, with the frog. You can draw on the paper too
- **Notes**: my writing, opened like the DSi Browser, with full posts on Substack
- There's a secret if you know the Konami code

## Controls

| Input | Does |
|---|---|
| Drag | Tilt the DS |
| Scroll / pinch | Zoom |
| Click the bottom screen | Touch screen |
| ← → | Scroll the menu |
| Enter / A | Open |
| Esc / B | Back |
| Click a cart | Swap it in |

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
git clone https://github.com/anushaisawesome/dsi-portfolio.git
cd dsi-portfolio
npm install
npm run dev            # http://localhost:3000
```

It runs without the assets below, it just looks and sounds plainer: missing sounds fall back to beeps and missing graphics to my own placeholder pixel art.

## Assets

Nothing from Nintendo is stored in this repo. Each folder in `public/` has a README saying exactly what goes in it, where it came from and how it was made.

| Folder | Source |
|---|---|
| `sounds` | [The Sounds Resource: System BIOS (DSi)](https://sounds.spriters-resource.com/ds_dsi/systembiosdsi/), card clicks from [audio.com](https://audio.com/auralspectrawizard/audio/inserting-and-removing-a-cartridge-in-a-nintendo-ds) |
| `music` | [archive.org: DSi System Music](https://archive.org/download/nintendo-dsi-system-music) |
| `boot`, `twilight-dsi`, `fonts/dsi` | [TWiLight Menu++](https://github.com/DS-Homebrew/TWiLightMenu) (GPL-3) |
| `dsi-ui` | [The Spriters Resource: System BIOS (DSi)](https://www.spriters-resource.com/ds_dsi/systembiosdsi/) and [Flipnote Studio](https://www.spriters-resource.com/ds_dsi/flipnotestudio/) |
| `camera` | [The Spriters Resource: System BIOS (DSi)](https://www.spriters-resource.com/ds_dsi/systembiosdsi/) (Camera frames and graffiti) |
| `pictochat` | [ayunami2000/ayunpictojava](https://github.com/ayunami2000/ayunpictojava) |
| `flipnote` | [The Spriters Resource: Flipnote Studio](https://www.spriters-resource.com/ds_dsi/flipnotestudio/) |
| `brand` | Wikimedia Commons |
| `album` | My DSi camera photos |

Deploying: `vercel deploy --prod` from a copy that has the assets. The Vercel CLI uploads gitignored files, so the assets go up even though git never sees them.

## Project layout

```
app/                Next.js page and layout
components/
  Experience.tsx    3D stage, lights, camera, keyboard and Konami code
  DSi.tsx           the cartridges, intro and cart-swap animations
  DSiBody.tsx       the placeholder DSi XL model
lib/
  screenUI.ts       everything drawn on the two 256×192 screens
  lcdMaterial.ts    the LCD shader
  sound.ts          sound effects and music
  sprites.ts        loads and recolours the menu graphics
scripts/
  nftr2atlas.py     converts DS .nftr fonts into a sprite sheet
public/             assets (see above)
```

## Credits

- [TWiLight Menu++](https://github.com/DS-Homebrew/TWiLightMenu) by RocketRobz and contributors, for the menu theme, font, boot graphics and timings
- The rippers at [The Spriters Resource](https://www.spriters-resource.com) and [The Sounds Resource](https://sounds.spriters-resource.com), including Citra and n3ctarine
- [NDS12](https://www.dafont.com/nds12.font) by Caveras
- auralspectrawizard for the cartridge recording

## License

My code is [MIT](LICENSE). The assets belong to their owners and aren't covered by it.
