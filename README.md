<p align="center">
  <img src="docs/dsi.png" width="360" alt="the site: my wine-red dsi xl showing the menu">
</p>

<h1 align="center">dsi-portfolio</h1>

my portfolio, as my wine-red dsi xl. it boots, the carts swap in and out, and the photos on the top screen are my actual dsi camera roll.

[anushaisawesome.vercel.app](https://anushaisawesome.vercel.app)

- **boot**: logo, health and safety screen, icons dropping into the menu. timings taken from [TWiLight Menu++](https://github.com/DS-Homebrew/TWiLightMenu)'s source
- **carts**: r4 has everything i've made, anulog is the suit and visuals, brain training is my research. tap one under the ds to swap it in
- **screen**: subpixels, the colour shift when you tilt it, glare
- try the konami code

## run

```sh
npm i
npm run dev
```

it runs without the assets below, it just looks and sounds plainer.

## assets

nothing from nintendo is stored in this repo. each folder in `public/` has a readme listing what goes in it and where it came from:

| folder | from |
|---|---|
| `sounds` | [The Sounds Resource](https://sounds.spriters-resource.com/ds_dsi/systembiosdsi/), card clicks from [audio.com](https://audio.com/auralspectrawizard/audio/inserting-and-removing-a-cartridge-in-a-nintendo-ds) |
| `music` | [archive.org: DSi System Music](https://archive.org/download/nintendo-dsi-system-music) |
| `boot`, `twilight-dsi`, `fonts/dsi` | [TWiLight Menu++](https://github.com/DS-Homebrew/TWiLightMenu) (GPL-3) |
| `dsi-ui` | [The Spriters Resource](https://www.spriters-resource.com/ds_dsi/systembiosdsi/), plus two icons cropped from a melonDS capture |
| `brand` | Wikimedia Commons |
| `album` | my photos |

the dsi font recreation in `fonts/nds12` is [NDS12 by Caveras](https://www.dafont.com/nds12.font) (CC BY-NC-SA 3.0).

to deploy, run `vercel deploy --prod` from a copy that has the assets. the cli uploads gitignored files, so they go up even though git never sees them.
