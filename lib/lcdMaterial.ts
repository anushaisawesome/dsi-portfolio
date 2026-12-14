// The DSi LCD look: hard pixels, RGB subpixel stripes, screen-door gaps,
// TN-panel colour shift with viewing angle, and the rainbow sheen the pixel grid throws off under light.
// The glossy glare is a separate reflective layer on top (see DSi.tsx).

import * as THREE from "three";

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec3 vRightW;
  varying vec3 vUpW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    mat3 m = mat3(modelMatrix);
    vNormalW = normalize(m * vec3(0.0, 0.0, 1.0));
    vRightW = normalize(m * vec3(1.0, 0.0, 0.0));
    vUpW = normalize(m * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 res;
  uniform float backlight;
  uniform float rainbow;
  uniform float tnShift;
  uniform vec3 lightPos;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec3 vRightW;
  varying vec3 vUpW;

  vec3 spectrum(float x) {
    // smooth rainbow, x in 0..1
    return clamp(abs(mod(x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  }

  void main() {
    vec2 p = vUv * res;
    vec2 cell = fract(p);
    // sampled directly (not snapped to the 256x192 grid) so a hi-res top screen keeps its detail;
    // the UI is drawn on the grid anyway, so it still reads as pixels
    vec3 col = texture2D(map, vUv).rgb;

    // how many screen pixels one LCD pixel covers; fade fine detail out when small (no moire)
    float lcdPerScreen = max(fwidth(p.x), fwidth(p.y));
    float detail = clamp((1.0 / max(lcdPerScreen, 1e-4) - 2.5) / 5.0, 0.0, 1.0);

    // RGB stripes inside each pixel
    float sx = cell.x * 3.0;
    vec3 stripe = vec3(
      smoothstep(0.0, 0.15, sx) * (1.0 - smoothstep(0.85, 1.0, sx)),
      smoothstep(1.0, 1.15, sx) * (1.0 - smoothstep(1.85, 2.0, sx)),
      smoothstep(2.0, 2.15, sx) * (1.0 - smoothstep(2.85, 3.0, sx))
    );
    vec3 sub = col * stripe * 2.6;
    // screen-door gaps between pixels
    float gx = smoothstep(0.0, 0.06, cell.x) * (1.0 - smoothstep(0.94, 1.0, cell.x));
    float gy = smoothstep(0.0, 0.1, cell.y) * (1.0 - smoothstep(0.9, 1.0, cell.y));
    float grid = gx * gy;
    vec3 lcd = mix(col, sub * mix(0.6, 1.0, grid), detail * 0.85);

    // viewing angle (TN panel): looking from above washes out, from below darkens and inverts
    vec3 V = normalize(cameraPosition - vWorldPos);
    float vert = dot(V, vUpW);
    float horiz = dot(V, vRightW);
    float gammaAdj = clamp(1.0 - vert * 1.4 * tnShift, 0.7, 2.2);
    lcd = pow(max(lcd, 0.0), vec3(gammaAdj));
    lcd = mix(lcd, vec3(dot(lcd, vec3(0.333))), clamp(abs(horiz) * 0.6 * tnShift, 0.0, 0.5));
    lcd += vec3(0.0, 0.01, 0.03) * abs(vert) * tnShift;

    // backlight + the LCD's grey-blue black level
    lcd = lcd * backlight + vec3(0.010, 0.012, 0.018);

    // diffraction rainbow from the pixel grid: strongest just off the light's mirror angle
    vec3 L = normalize(lightPos - vWorldPos);
    vec3 Hh = normalize(L + V);
    vec2 ht = vec2(dot(Hh, vRightW), dot(Hh, vUpW));
    float tang = length(ht);
    float lobe = exp(-pow((tang - 0.16) / 0.07, 2.0)) * pow(max(dot(vNormalW, Hh), 0.0), 6.0);
    vec3 rb = mix(spectrum(fract(tang * 4.0 + (ht.x - ht.y) * 1.5)), vec3(0.6), 0.3) * lobe * rainbow;
    rb *= mix(1.0, 0.55 + 0.45 * grid, detail);
    // it shows over dark pixels; bright pixels drown it out
    rb *= 1.0 - 0.75 * clamp(dot(lcd, vec3(0.333)), 0.0, 1.0);

    gl_FragColor = vec4(lcd + rb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeLCDMaterial(texture: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      res: { value: new THREE.Vector2(256, 192) },
      backlight: { value: 1.0 },
      rainbow: { value: 0.12 },
      tnShift: { value: 0.6 },
      lightPos: { value: new THREE.Vector3(9, 16, 10) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
}

export function makeScreenTexture(canvas: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
