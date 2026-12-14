// The live visualiser for songs people search in the Sound app.
// PLACEHOLDER: plain bars + a waveform so the player works. This file is the slot for my own visualiser.
// `freq` is 0-255 per frequency bin (low to high), `wave` is the waveform (128 = silence), t in seconds.

export function drawLiveViz(ctx: CanvasRenderingContext2D, freq: Uint8Array, wave: Uint8Array, t: number, w: number, h: number) {
  ctx.fillStyle = "#0d0b12";
  ctx.fillRect(0, 0, w, h);
  const bars = 32;
  const bw = w / bars;
  for (let i = 0; i < bars; i++) {
    // log-ish spacing so the bass isn't squashed into one bar
    const v = freq[Math.floor(Math.pow(i / bars, 1.8) * freq.length * 0.7)] / 255;
    const bh = v * h * 0.8;
    ctx.fillStyle = `hsl(${330 - i * 3}, 85%, ${45 + v * 25}%)`;
    ctx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.beginPath();
  for (let i = 0; i < wave.length; i += 4) {
    const x = (i / wave.length) * w;
    const y = h * 0.4 + ((wave[i] - 128) / 128) * h * 0.25;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  void t;
}
