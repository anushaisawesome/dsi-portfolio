// Launch-dot paths (12 dots x 36 frames). The table comes from TWiLight Menu++ (GPL-3), so it isn't
// stored in this repo: it loads from public/boot/launch-dots.json (see public/boot/README.md).
export let LAUNCH_DOTS_XY: number[][][] = [];
export let LAUNCH_DOTS_SIZE: number[][] = [];

fetch("/boot/launch-dots.json")
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    if (!d) return;
    LAUNCH_DOTS_XY = d.xy;
    LAUNCH_DOTS_SIZE = d.size;
  })
  .catch(() => {});
