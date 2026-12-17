import { VisualEffectConfig } from '../types/studio';
import { applyChromaAndLutToImageData } from './lut';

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

    const [kr, kg, kb] = hexToNormRgb(eff.chromaKeyColor || '#00B140');
    gl.uniform1f(gl.getUniformLocation(program, 'u_useLut'), hasLut ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(program, 'u_lutBlend'), Math.max(0, Math.min(1, (eff.lutIntensity ?? 100) / 100)));
    gl.uniform1f(gl.getUniformLocation(program, 'u_useChroma'), eff.chromaKeyEnabled ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, 'u_keyColor'), kr, kg, kb);
    gl.uniform1f(gl.getUniformLocation(program, 'u_tolerance'), (eff.chromaKeyTolerance ?? 58) / 255);
    gl.uniform1f(gl.getUniformLocation(program, 'u_useBgRemove'), eff.aiBackgroundRemove ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, 'u_bgColor'), 0.12, 0.14, 0.18);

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
