/*
 * Raw WebGL2 renderer for the stained-glass window: one program, no textures.
 * Draws when asked; the component decides whether the clouds keep drifting.
 */

import { STAINED_FRAG, STAINED_VERT } from './stained-shaders';
import { FORMS, MOTIFS, PALETTES, SYMMETRIES, type StainedLook } from './stained-look';
import { hexToRgb } from './glass-look';

const FORM_A: Record<string, number> = { lancet: 1.9, rose: 1.0, rect: 1.6, fill: 1.0 };
const FORM_MOTIF_R: Record<string, (A: number) => number> = {
  lancet: () => 0.62,
  rose: A => A * 0.95 * 0.34,
  rect: () => 0.58,
  fill: () => 0.9,
};
const FORM_CENTER_Y: Record<string, (A: number) => number> = {
  lancet: A => A * 0.92,
  rose: A => A,
  rect: A => A,
  fill: A => A,
};
const FORM_BORDER_SEGS: Record<string, number> = { lancet: 64, rose: 72, rect: 60, fill: 60 };

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || (gl.isContextLost() ? 'context lost' : 'shader failed'));
  }
  return sh;
}

export class StainedRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private width = 1;
  private height = 1;
  private bloomTex: WebGLTexture;
  private bloomFbo: WebGLFramebuffer;
  private bloomW = 1;
  private bloomH = 1;
  look: StainedLook;

  constructor(canvas: HTMLCanvasElement, look: StainedLook) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.look = look;
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, STAINED_VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, STAINED_FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    }
    this.program = program;
    gl.useProgram(program);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)!;
      const name = info.name.replace('[0]', '');
      this.uniforms.set(name, gl.getUniformLocation(program, info.name));
    }
    this.bloomTex = gl.createTexture()!;
    this.bloomFbo = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.get('uBloomTex') ?? null, 0);
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.gl.canvas.width = this.width;
    this.gl.canvas.height = this.height;
    // The bloom buffer is a quarter of the size; its mips do the blurring.
    const gl = this.gl;
    this.bloomW = Math.max(1, Math.floor(this.width / 4));
    this.bloomH = Math.max(1, Math.floor(this.height / 4));
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.bloomW, this.bloomH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  render(timeSec: number) {
    const gl = this.gl;
    const L = this.look;
    const u = (name: string) => this.uniforms.get(name) ?? null;
    const A = FORM_A[L.form];
    const pal = PALETTES[L.palette] ?? PALETTES.chartres;
    const cols = new Float32Array(24);
    const weights = new Float32Array(8);
    pal.cols.slice(0, 8).forEach((hex, i) => {
      const [r, g, b] = hexToRgb(hex);
      cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = b;
      weights[i] = pal.w[i];
    });

    gl.useProgram(this.program);
    gl.uniform1f(u('uTime'), timeSec);
    gl.uniform1f(u('uA'), A);
    gl.uniform1f(u('uFit'), L.fit);
    gl.uniform1i(u('uForm'), FORMS.indexOf(L.form));
    gl.uniform1f(u('uSeed'), (L.seed % 1000) * 0.137 + 3.7);
    gl.uniform1f(u('uPieces'), L.pieces);
    gl.uniform1i(u('uSym'), SYMMETRIES.indexOf(L.symmetry));
    gl.uniform1i(u('uMotif'), MOTIFS.indexOf(L.motif));
    gl.uniform1f(u('uMotifR'), FORM_MOTIF_R[L.form](A) * L.motifSize);
    gl.uniform1f(u('uCenterY'), FORM_CENTER_Y[L.form](A));
    gl.uniform1f(u('uBorderW'), L.border);
    gl.uniform1f(u('uBorderSegs'), FORM_BORDER_SEGS[L.form]);
    gl.uniform1f(u('uLead'), L.lead);
    gl.uniform1f(u('uWarp'), L.warp);
    gl.uniform1f(u('uSplit'), L.split);
    gl.uniform3fv(u('uPal'), cols);
    gl.uniform1fv(u('uPalW'), weights);
    gl.uniform1i(u('uPalN'), Math.min(8, pal.cols.length));
    gl.uniform1f(u('uClearBias'), pal.clearBias);
    gl.uniform1i(u('uType0'), pal.types[0]);
    gl.uniform1i(u('uType1'), pal.types[1]);
    gl.uniform1f(u('uTex'), L.texture);
    gl.uniform1f(u('uHour'), L.hour);
    gl.uniform1f(u('uCloud'), L.cloud);
    gl.uniform1f(u('uSun'), L.sun);
    gl.uniform1f(u('uBloom'), L.bloom);

    // Pass 0: the linear scene, small, into the bloom buffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFbo);
    gl.viewport(0, 0, this.bloomW, this.bloomH);
    gl.uniform2f(u('uRes'), this.bloomW, this.bloomH);
    gl.uniform1i(u('uPass'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTex);
    gl.generateMipmap(gl.TEXTURE_2D);

    // Pass 1: the picture, with the glow added.
    gl.viewport(0, 0, this.width, this.height);
    gl.uniform2f(u('uRes'), this.width, this.height);
    gl.uniform1i(u('uPass'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.deleteTexture(this.bloomTex);
    this.gl.deleteFramebuffer(this.bloomFbo);
    this.gl.deleteProgram(this.program);
  }
}
