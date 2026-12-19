import { TransitionType, VisualEffectConfig } from '../types/studio';
import { applyChromaAndLutToImageData } from './lut';
import { sampleBorderBackgroundColor } from './smartVision';

interface WebGLFxState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  srcTex: WebGLTexture;
  lutTex: WebGLTexture;
  lastLutKey: string;
}

let fxState: WebGLFxState | null = null;
let webglUnavailable = false;

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
precision highp sampler3D;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform sampler3D u_lut;
uniform float u_useLut;
uniform float u_lutBlend;

uniform float u_useChroma;
uniform vec3 u_keyColor;
uniform float u_tolerance;

uniform float u_useBgRemove;
uniform vec3 u_bgColor;

uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_temperature;
uniform float u_vignette;

void main() {
  vec4 c = texture(u_tex, v_uv);
  float alpha = c.a;
  vec3 rgb = c.rgb;

  // Chroma Key + spill suppression
  if (u_useChroma > 0.5) {
    float d = distance(rgb, u_keyColor);
    float tol = u_tolerance;
    float soft = max(0.06, tol * 0.4);
    if (d < tol) {
      alpha = 0.0;
    } else if (d < tol + soft) {
      float factor = (d - tol) / soft;
      alpha *= factor;
      // Suppress color spill along edge
      float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(vec3(lum), rgb, clamp(factor + 0.25, 0.0, 1.0));
    }
  }

  // Portrait edge-weighted AI cutout fallback
  if (u_useBgRemove > 0.5) {
    vec2 p = v_uv - vec2(0.5, 0.45);
    float radial = length(vec2(p.x * 1.25, p.y));
    float bgDist = distance(rgb, u_bgColor);
    if (radial > 0.34 && bgDist < 0.24) {
      float fade = clamp((bgDist - 0.11) / 0.13, 0.0, 1.0) * clamp((0.48 - radial) / 0.14, 0.0, 1.0);
      alpha *= fade;
    }
  }

  // Color grading controls
  rgb += u_brightness;
  rgb = (rgb - 0.5) * u_contrast + 0.5;
  float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(vec3(luma), rgb, u_saturation);
  rgb.r += u_temperature * 0.18;
  rgb.b -= u_temperature * 0.18;
  rgb = clamp(rgb, 0.0, 1.0);

  // 3D LUT sampling
  if (u_useLut > 0.5 && u_lutBlend > 0.0) {
    vec3 lutColor = texture(u_lut, rgb).rgb;
    rgb = mix(rgb, lutColor, u_lutBlend);
  }

  // Vignette
  if (u_vignette > 0.01) {
    float dist = distance(v_uv, vec2(0.5, 0.5));
    float vig = smoothstep(0.32, 0.85, dist);
    rgb *= 1.0 - vig * min(0.75, u_vignette);
  }

  outColor = vec4(rgb * alpha, alpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function initWebGL2Fx(): WebGLFxState | null {
  if (webglUnavailable || typeof document === 'undefined') return null;
  if (fxState) return fxState;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    webglUnavailable = true;
    return null;
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    webglUnavailable = true;
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    webglUnavailable = true;
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    webglUnavailable = true;
    return null;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const srcTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const lutTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_3D, lutTex);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

  fxState = { canvas, gl, program, srcTex, lutTex, lastLutKey: '' };
  return fxState;
}

function hexToNormRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255 || 0,
      parseInt(clean[1] + clean[1], 16) / 255 || 1,
      parseInt(clean[2] + clean[2], 16) / 255 || 0,
    ];
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0.7,
    Number.isFinite(b) ? b : 0.25,
  ];
}

let cpuFallbackCanvas: HTMLCanvasElement | null = null;

/**
 * Processes Chroma Key, 3D LUTs, AI subject cutout, and color grading via GPU WebGL2 shaders,
 * gracefully falling back to Canvas 2D pixel processing when WebGL2 is unavailable.
 */
export function processClipWithWebGLFx(
  source: CanvasImageSource,
  targetW: number,
  targetH: number,
  eff: VisualEffectConfig
): HTMLCanvasElement | null {
  const w = Math.max(2, Math.min(1280, Math.round(targetW)));
  const h = Math.max(2, Math.min(1280, Math.round(targetH)));
  const hasLut = Boolean(eff.lutData && eff.lutSize && eff.lutData.length >= eff.lutSize ** 3 * 3);

  const state = initWebGL2Fx();
  if (state) {
    const { canvas, gl, program, srcTex, lutTex } = state;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
    gl.uniform1i(gl.getUniformLocation(program, 'u_tex'), 0);

    if (hasLut && eff.lutSize && eff.lutData) {
      const lutKey = `${eff.lutName || 'lut'}_${eff.lutSize}_${eff.lutData.length}`;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, lutTex);
      if (state.lastLutKey !== lutKey) {
        const size = eff.lutSize;
        const rgba = new Uint8Array(size * size * size * 4);
        for (let i = 0, j = 0; i < eff.lutData.length && j < rgba.length; i += 3, j += 4) {
          rgba[j] = Math.round(eff.lutData[i] * 255);
          rgba[j + 1] = Math.round(eff.lutData[i + 1] * 255);
          rgba[j + 2] = Math.round(eff.lutData[i + 2] * 255);
          rgba[j + 3] = 255;
        }
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        state.lastLutKey = lutKey;
      }
      gl.uniform1i(gl.getUniformLocation(program, 'u_lut'), 1);
    }

    const borderBg = eff.aiBackgroundRemove
      ? sampleBorderBackgroundColor(source)
      : { r: 0.12, g: 0.14, b: 0.18 };
    const [kr, kg, kb] = hexToNormRgb(eff.chromaKeyColor || '#00B140');
    gl.uniform1f(gl.getUniformLocation(program, 'u_useLut'), hasLut ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(program, 'u_lutBlend'), Math.max(0, Math.min(1, (eff.lutIntensity ?? 100) / 100)));
    gl.uniform1f(gl.getUniformLocation(program, 'u_useChroma'), eff.chromaKeyEnabled ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, 'u_keyColor'), kr, kg, kb);
    gl.uniform1f(gl.getUniformLocation(program, 'u_tolerance'), (eff.chromaKeyTolerance ?? 58) / 255);
    gl.uniform1f(gl.getUniformLocation(program, 'u_useBgRemove'), eff.aiBackgroundRemove ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, 'u_bgColor'), borderBg.r, borderBg.g, borderBg.b);

    gl.uniform1f(gl.getUniformLocation(program, 'u_brightness'), eff.brightness / 200);
    gl.uniform1f(gl.getUniformLocation(program, 'u_contrast'), 1 + eff.contrast / 100);
    gl.uniform1f(gl.getUniformLocation(program, 'u_saturation'), 1 + eff.saturation / 100);
    gl.uniform1f(gl.getUniformLocation(program, 'u_temperature'), eff.temperature / 100);
    gl.uniform1f(gl.getUniformLocation(program, 'u_vignette'), eff.vignette / 120);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return canvas;
  }

  // CPU Canvas2D Fallback
  if (typeof document === 'undefined') return null;
  if (!cpuFallbackCanvas) cpuFallbackCanvas = document.createElement('canvas');
  cpuFallbackCanvas.width = w;
  cpuFallbackCanvas.height = h;
  const ctx = cpuFallbackCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  applyChromaAndLutToImageData(imgData, eff);
  ctx.putImageData(imgData, 0, 0);
  return cpuFallbackCanvas;
}

export function isWebGL2FxSupported(): boolean {
  return Boolean(initWebGL2Fx());
}

interface WebGLTransitionState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  texA: WebGLTexture;
  texB: WebGLTexture;
}

let transState: WebGLTransitionState | null = null;
let transUnavailable = false;

const TRANS_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_from;
uniform sampler2D u_to;
uniform float u_progress;
uniform int u_mode; // 0..15 covering all 16 TransitionType effects

float hash(float n) { return fract(sin(n) * 43758.5453123); }

void main() {
  float p = clamp(u_progress, 0.0, 1.0);
  vec4 a = texture(u_from, v_uv);
  vec4 b = texture(u_to, v_uv);

  if (u_mode == 1) {
    // wipe_right with soft edge
    float edge = smoothstep(p - 0.06, p + 0.06, v_uv.x);
    outColor = mix(b, a, edge);
    return;
  }
  if (u_mode == 2) {
    // slide_left
    vec2 uvA = vec2(v_uv.x + p, v_uv.y);
    vec2 uvB = vec2(v_uv.x - (1.0 - p), v_uv.y);
    outColor = v_uv.x < 1.0 - p ? texture(u_from, uvA) : texture(u_to, uvB);
    return;
  }
  if (u_mode == 3) {
    // slide_up
    vec2 uvA = vec2(v_uv.x, v_uv.y + p);
    vec2 uvB = vec2(v_uv.x, v_uv.y - (1.0 - p));
    outColor = v_uv.y < 1.0 - p ? texture(u_from, uvA) : texture(u_to, uvB);
    return;
  }
  if (u_mode == 4) {
    // zoom_in
    float sA = mix(1.0, 1.35, p);
    float sB = mix(0.82, 1.0, p);
    vec2 uvA = (v_uv - 0.5) / sA + 0.5;
    vec2 uvB = (v_uv - 0.5) / sB + 0.5;
    outColor = mix(texture(u_from, clamp(uvA, 0.0, 1.0)), texture(u_to, clamp(uvB, 0.0, 1.0)), p);
    return;
  }
  if (u_mode == 5) {
    // film_burn
    float flare = sin(p * 3.14159265);
    vec4 mixed = mix(a, b, smoothstep(0.2, 0.8, p));
    vec3 burn = vec3(1.0, 0.45, 0.1) * flare * 0.85 * (1.0 - distance(v_uv, vec2(0.5, 0.5)) * 0.7);
    outColor = vec4(clamp(mixed.rgb + burn, 0.0, 1.0), 1.0);
    return;
  }
  if (u_mode == 6) {
    // glitch
    float band = floor(v_uv.y * 28.0);
    float jitter = (hash(band + floor(p * 18.0)) - 0.5) * 0.08 * sin(p * 3.14159265);
    vec2 uvJ = vec2(clamp(v_uv.x + jitter, 0.0, 1.0), v_uv.y);
    float r = mix(texture(u_from, uvJ + vec2(0.012 * sin(p * 3.14159265), 0.0)).r, texture(u_to, uvJ).r, p);
    float g = mix(texture(u_from, uvJ).g, texture(u_to, uvJ).g, p);
    float bl = mix(texture(u_from, uvJ - vec2(0.012 * sin(p * 3.14159265), 0.0)).b, texture(u_to, uvJ).b, p);
    outColor = vec4(r, g, bl, 1.0);
    return;
  }
  if (u_mode == 7) {
    // split_reveal
    float dist = abs(v_uv.x - 0.5) * 2.0;
    float mask = smoothstep(p - 0.05, p + 0.05, dist);
    outColor = mix(b, a, mask);
    return;
  }
  if (u_mode == 8) {
    // whip_pan with directional motion blur
    float blurAmt = sin(p * 3.14159265) * 0.06;
    float xOff = (p < 0.5 ? p * 2.0 : (p - 1.0) * 2.0) * 0.9;
    vec4 acc = vec4(0.0);
    for (int i = -2; i <= 2; i++) {
      float dx = float(i) * blurAmt * 0.35;
      vec2 u = vec2(fract(v_uv.x + xOff + dx), v_uv.y);
      acc += (p < 0.5 ? texture(u_from, u) : texture(u_to, u)) * 0.2;
    }
    outColor = acc;
    return;
  }
  if (u_mode == 9) {
    // flash_white
    vec4 base = p < 0.5 ? a : b;
    float flash = pow(sin(p * 3.14159265), 2.2);
    outColor = vec4(mix(base.rgb, vec3(1.0), flash * 0.95), 1.0);
    return;
  }
  if (u_mode == 10) {
    // spin_zoom
    float angle = sin(p * 3.14159265) * 1.15;
    float cs = cos(angle);
    float sn = sin(angle);
    float sc = mix(1.0, 1.65, sin(p * 3.14159265));
    vec2 centered = (v_uv - 0.5) / sc;
    vec2 rot = vec2(centered.x * cs - centered.y * sn, centered.x * sn + centered.y * cs) + 0.5;
    vec2 uvC = clamp(rot, 0.0, 1.0);
    outColor = mix(texture(u_from, uvC), texture(u_to, uvC), smoothstep(0.3, 0.7, p));
    return;
  }
  if (u_mode == 11) {
    // rgb_split
    float amt = sin(p * 3.14159265) * 0.032;
    vec4 base = mix(a, b, smoothstep(0.25, 0.75, p));
    vec4 shiftR = mix(texture(u_from, clamp(v_uv + vec2(amt, 0.0), 0.0, 1.0)), texture(u_to, clamp(v_uv + vec2(amt, 0.0), 0.0, 1.0)), p);
    vec4 shiftB = mix(texture(u_from, clamp(v_uv - vec2(amt, 0.0), 0.0, 1.0)), texture(u_to, clamp(v_uv - vec2(amt, 0.0), 0.0, 1.0)), p);
    outColor = vec4(shiftR.r, base.g, shiftB.b, 1.0);
    return;
  }
  if (u_mode == 12) {
    // luma_fade
    float luma = dot(a.rgb, vec3(0.299, 0.587, 0.114));
    float mask = smoothstep(p - 0.18, p + 0.18, luma);
    outColor = mix(b, a, mask);
    return;
  }
  if (u_mode == 13) {
    // curtain_open (vertical top/bottom reveal)
    float distY = abs(v_uv.y - 0.5) * 2.0;
    float mask = smoothstep(p - 0.05, p + 0.05, distY);
    outColor = mix(b, a, mask);
    return;
  }
  if (u_mode == 14) {
    // ripple_wave
    vec2 center = v_uv - 0.5;
    float dist = length(center);
    float wave = sin(dist * 28.0 - p * 14.0) * 0.025 * sin(p * 3.14159265);
    vec2 uvW = clamp(v_uv + normalize(center + 0.0001) * wave, 0.0, 1.0);
    outColor = mix(texture(u_from, uvW), texture(u_to, uvW), smoothstep(0.2, 0.8, p));
    return;
  }
  if (u_mode == 15) {
    // pixel_dissolve
    float pixelSize = max(1.0, sin(p * 3.14159265) * 34.0);
    vec2 grid = vec2(640.0, 360.0) / pixelSize;
    vec2 uvP = (floor(v_uv * grid) + 0.5) / grid;
    float cellNoise = hash(dot(floor(v_uv * grid), vec2(12.9898, 78.233)));
    outColor = p > cellNoise ? texture(u_to, uvP) : texture(u_from, uvP);
    return;
  }
  outColor = mix(a, b, p);
}`;

function initWebGL2Transition(): WebGLTransitionState | null {
  if (transUnavailable || typeof document === 'undefined') return null;
  if (transState) return transState;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    transUnavailable = true;
    return null;
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, TRANS_FRAG_SRC);
  if (!vs || !fs) {
    transUnavailable = true;
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    transUnavailable = true;
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    transUnavailable = true;
    return null;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const mkTex = () => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };

  transState = { canvas, gl, program, texA: mkTex(), texB: mkTex() };
  return transState;
}

function transitionModeCode(type: TransitionType): number {
  switch (type) {
    case 'wipe_right':
      return 1;
    case 'slide_left':
      return 2;
    case 'slide_up':
      return 3;
    case 'zoom_in':
      return 4;
    case 'film_burn':
      return 5;
    case 'glitch':
      return 6;
    case 'split_reveal':
      return 7;
    case 'whip_pan':
      return 8;
    case 'flash_white':
      return 9;
    case 'spin_zoom':
      return 10;
    case 'rgb_split':
      return 11;
    case 'luma_fade':
      return 12;
    case 'curtain_open':
      return 13;
    case 'ripple_wave':
      return 14;
    case 'pixel_dissolve':
      return 15;
    case 'crossfade':
    default:
      return 0;
  }
}

let cpuTransCanvas: HTMLCanvasElement | null = null;

/**
 * GPU-accelerated WebGL2 transition blend between two frames with automatic Canvas2D fallback.
 */
export function renderGpuTransitionFrame(
  fromSrc: CanvasImageSource,
  toSrc: CanvasImageSource,
  targetW: number,
  targetH: number,
  progress: number,
  type: TransitionType
): HTMLCanvasElement | null {
  const w = Math.max(2, Math.min(1280, Math.round(targetW)));
  const h = Math.max(2, Math.min(1280, Math.round(targetH)));
  const p = Math.max(0, Math.min(1, progress));

  const state = initWebGL2Transition();
  if (state) {
    const { canvas, gl, program, texA, texB } = state;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fromSrc as TexImageSource);
    gl.uniform1i(gl.getUniformLocation(program, 'u_from'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, toSrc as TexImageSource);
    gl.uniform1i(gl.getUniformLocation(program, 'u_to'), 1);

    gl.uniform1f(gl.getUniformLocation(program, 'u_progress'), p);
    gl.uniform1i(gl.getUniformLocation(program, 'u_mode'), transitionModeCode(type));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return canvas;
  }

  // Canvas 2D fallback
  if (typeof document === 'undefined') return null;
  if (!cpuTransCanvas) cpuTransCanvas = document.createElement('canvas');
  cpuTransCanvas.width = w;
  cpuTransCanvas.height = h;
  const ctx = cpuTransCanvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.drawImage(fromSrc, 0, 0, w, h);
  ctx.globalAlpha = p;
  ctx.drawImage(toSrc, 0, 0, w, h);
  ctx.globalAlpha = 1;
  return cpuTransCanvas;
}
