import * as THREE from 'three';
import { uniform, uv, texture, vec2, vec3, vec4, float, mix, smoothstep, cameraViewMatrix } from 'three/tsl';

const N = 256, T = 1024;
const LOW_M = 48, HIGH_M = 12, P0 = 0.55, P1 = 0.68;

function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Seamlessly tiling fBM, stretched to 0..1
function fbm(size, base, octaves, seed) {
  const out = new Float32Array(size * size), rand = rng(seed);
  for (let o = 0, amp = 0.5; o < octaves; o++, amp *= 0.5) {
    const f = base << o, g = Float32Array.from({ length: f * f }, rand);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = x / size * f, py = y / size * f;
      const ix = px | 0, iy = py | 0, jx = (ix + 1) % f, jy = (iy + 1) % f;
      let tx = px - ix, ty = py - iy;
      tx *= tx * (3 - 2 * tx); ty *= ty * (3 - 2 * ty);
      const a = g[iy * f + ix] + (g[iy * f + jx] - g[iy * f + ix]) * tx;
      const b = g[jy * f + ix] + (g[jy * f + jx] - g[jy * f + ix]) * tx;
      out[y * size + x] += (a + (b - a) * ty) * amp;
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return out.map(v => (v - lo) / (hi - lo));
}

// One noise array feeds both the GPU mask and the CPU query
const noise = new Uint8Array(N * N * 4);
const low = fbm(N, 4, 4, 11), high = fbm(N, 8, 4, 97);
for (let i = 0; i < N * N; i++) noise.set([low[i] * 255, high[i] * 255, 0, 255], i * 4);

function sample(u, v, c) {
  const x = u * N - 0.5, y = v * N - 0.5, ix = Math.floor(x), iy = Math.floor(y);
  const tx = x - ix, ty = y - iy;
  const at = (i, j) => noise[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4 + c] / 255;
  const a = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx;
  const b = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx;
  return a * (1 - ty) + b * ty;
}

const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function queryPuddleWetness(lateral, distance, wetness = 1) {
  const lane = ((((Math.abs(lateral) - 0.5) % 3.5) + 3.5) % 3.5) - 1.75;
  const rut = 1 - sstep(0, 0.5, Math.abs(Math.abs(lane) - 0.8));
  const n = sample(lateral / LOW_M, distance / LOW_M, 0) * 0.68
          + sample(lateral / HIGH_M, distance / HIGH_M, 1) * 0.32;
  return sstep(P0, P1, n + rut * 0.06) * wetness;
}

function dataTexture(data, size, anisotropy, mips, srgb = false) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function asphalt(anisotropy) {
  const grain = fbm(T, 128, 3, 5), patch = fbm(T, 4, 4, 23), rand = rng(41);
  const crack = new Uint8Array(T * T);
  for (let c = 0; c < 55; c++) {
    let x = rand() * T, y = rand() * T, a = rand() * 6.283;
    for (let s = 0; s < 260; s++) {
      a += (rand() - 0.5) * 0.7;
      x = (x + Math.cos(a) + T) % T; y = (y + Math.sin(a) + T) % T;
      crack[(y | 0) * T + (x | 0)] = 1;
    }
  }
  const h = i => grain[i] * 1.6 - crack[i] * 2;
  const col = new Uint8Array(T * T * 4), rough = new Uint8Array(T * T * 4), nrm = new Uint8Array(T * T * 4);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const i = y * T + x, k = i * 4;
    const m = Math.min(1, Math.max(0, grain[i] * 0.7 + patch[i] * 0.5 - 0.1));
    const dark = crack[i] ? 0.45 : 1;
    col.set([(35 + 19 * m) * dark, (38 + 20 * m) * dark, (42 + 22 * m) * dark, 255], k);
    const r = (0.58 + 0.26 * patch[i]) * 255;
    rough.set([r, r, r, 255], k);
    const dx = h(y * T + (x + 1) % T) - h(y * T + (x + T - 1) % T);
    const dy = h(((y + 1) % T) * T + x) - h(((y + T - 1) % T) * T + x);
    const l = Math.hypot(dx, dy, 1);
    nrm.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], k);
  }
  return {
    color: dataTexture(col, T, anisotropy, true, true),
    rough: dataTexture(rough, T, anisotropy, true),
    normal: dataTexture(nrm, T, anisotropy, true)
  };
}

export function createRoadMaterial(renderer) {
  const maps = asphalt(Math.min(8, renderer.getMaxAnisotropy()));
  const noiseTex = dataTexture(noise, N, 1, false);
  const uniforms = {
    wetness: uniform(1), rain: uniform(1), time: uniform(0),
    lampColor: uniform(new THREE.Color(0xffa648)), lampPower: uniform(0.7)
  };

  const p = uv();                       // (lateral m, distance m)
  const ax = p.x.abs();
  const lane = ax.sub(0.5).mod(3.5).sub(1.75);
  const rut = smoothstep(0, 0.5, lane.abs().sub(0.8).abs()).oneMinus();

  const nLow = texture(noiseTex, p.div(LOW_M)).level(0).r;
  const nHigh = texture(noiseTex, p.div(HIGH_M)).level(0).g;
  const puddle = smoothstep(P0, P1, nLow.mul(0.68).add(nHigh.mul(0.32)).add(rut.mul(0.06)))
    .mul(uniforms.wetness);

  // Markings
  const line = (d, w) => smoothstep(w, w + 0.03, d).oneMinus();
  const dash = smoothstep(0.32, 0.34, p.y.div(9).fract()).oneMinus();
  const dividers = line(ax.sub(4).abs(), 0.06).add(line(ax.sub(7.5).abs(), 0.06)).mul(dash);
  const edges = line(ax.sub(0.6).abs(), 0.07).add(line(ax.sub(11).abs(), 0.07));
  const chip = smoothstep(0.25, 0.5, texture(noiseTex, p.div(3)).g).mul(0.5).add(0.45);

  let color = texture(maps.color, p.div(4)).rgb.mul(rut.mul(0.18).oneMinus());
  color = mix(color, vec3(0.55, 0.55, 0.5), dividers.clamp(0, 1).mul(chip));
  color = mix(color, vec3(0.33, 0.2, 0.045), edges.clamp(0, 1).mul(chip));
  color = color.mul(mix(float(1), float(0.76), uniforms.wetness.mul(0.6)));
  color = mix(color, color.mul(0.5), puddle);

  // Raindrop rings: returns a slope in (lateral, distance)
  const ripple = (offset, speed) => {
    const q = p.mul(2).add(offset);
    const cell = q.floor().mod(64);
    const h = cell.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract();
    const f = q.fract().sub(0.5).sub(vec2(h, h.mul(7).fract()).sub(0.5).mul(0.3));
    const d = f.length();
    const age = uniforms.time.mul(speed).add(h).fract();
    const off = d.sub(age.mul(0.4));
    const ring = off.mul(70).sin().mul(smoothstep(0, 0.07, off.abs()).oneMinus()).mul(age.oneMinus());
    return f.div(d.max(0.001)).mul(ring);
  };
  const rings = ripple(vec2(0, 0), 1.3).add(ripple(vec2(0.47, 0.71), 1.7))
    .mul(puddle).mul(uniforms.rain).mul(0.3);

  const bump = texture(maps.normal, p.div(4)).xy.mul(2).sub(1).mul(puddle.oneMinus());
  const slope = bump.add(rings);
  const worldNormal = vec3(slope.x, 1, slope.y.negate()).normalize();

  // Stretched lamp streaks, lamps every 30 m at lateral ±11.5
  const across = ax.sub(9.5).div(0.55);
  const along = p.y.div(30).fract().sub(0.5).mul(30).div(6);
  const streak = across.mul(across).add(along.mul(along)).negate().exp();

  const material = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  material.colorNode = color;
  material.roughnessNode = mix(texture(maps.rough, p.div(4)).r, float(0.03), puddle);
  material.normalNode = cameraViewMatrix.mul(vec4(worldNormal, 0)).xyz.normalize();
  material.emissiveNode = uniforms.lampColor.mul(streak)
    .mul(puddle.add(uniforms.wetness.mul(0.15))).mul(uniforms.lampPower);

  return { material, uniforms };
}