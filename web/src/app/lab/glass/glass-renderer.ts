/*
 * Raw WebGL2 renderer for the glass block: one program, one relief atlas,
 * one scene texture. Draws only when asked.
 */

import { buildReliefAtlas, LAYER_COUNT } from './glass-maps';
import { FRAG, VERT } from './glass-shaders';
import { hexToRgb, type GlassLook } from './glass-look';
import { PALETTES } from './stained-look';

const RELIEF_SIZE = 512;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || (gl.isContextLost() ? 'context lost' : 'shader failed'));
  }
  return sh;
}

export class GlassRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private relief: WebGLTexture;
  private env: WebGLTexture;
  private reliefKey = '';
  private envAspect = 16 / 9;
  private look: GlassLook;
  private width = 1;
  private height = 1;
  tilt = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, look: GlassLook) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.look = look;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    }
    this.program = program;
    gl.useProgram(program);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)!;
      this.uniforms.set(info.name.replace('[0]', ''), gl.getUniformLocation(program, info.name));
    }

    this.relief = gl.createTexture()!;
    this.env = gl.createTexture()!;
    // A 1x1 grey scene until one arrives.
    gl.bindTexture(gl.TEXTURE_2D, this.env);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.uniform1i(this.uniforms.get('uRelief')!, 0);
    gl.uniform1i(this.uniforms.get('uEnv')!, 1);
    this.ensureRelief();
  }

  setLook(look: GlassLook) {
    this.look = look;
    this.ensureRelief();
  }

  /* The scene behind the glass: any drawable image or canvas. */
  setScene(source: TexImageSource & { width: number; height: number }) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.env);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.envAspect = source.width / source.height;
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.gl.canvas.width = this.width;
    this.gl.canvas.height = this.height;
  }

  private ensureRelief() {
    const { grout, border, heightAmp, noise } = this.look;
    const key = [grout, border, heightAmp, noise].join('|');
    if (key === this.reliefKey) return;
    this.reliefKey = key;
    const gl = this.gl;
    const data = buildReliefAtlas({ size: RELIEF_SIZE, grout, border, heightAmp, noise });
    gl.activeTexture(gl.TEXTURE0);
    gl.deleteTexture(this.relief);
    this.relief = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.relief);
    const levels = Math.floor(Math.log2(RELIEF_SIZE)) + 1;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, RELIEF_SIZE, RELIEF_SIZE, LAYER_COUNT);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, RELIEF_SIZE, RELIEF_SIZE, LAYER_COUNT, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  render() {
    const gl = this.gl;
    const L = this.look;
    const u = (name: string) => this.uniforms.get(name) ?? null;
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.relief);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.env);

    const aspect = this.width / this.height;
    const cols = L.cols;
    const rows = Math.max(1, Math.round(cols / aspect));
    gl.uniform2f(u('uCells'), cols, rows);
    gl.uniform2f(u('uTilt'), this.tilt.x, this.tilt.y);
    gl.uniform1f(u('uPersp'), L.persp);
    gl.uniform1f(u('uDistortion'), L.distortion);
    gl.uniform1f(u('uParallax'), L.parallax);
    gl.uniform1f(u('uNormalBlur'), L.normalBlur);
    gl.uniform1f(u('uBlockDepth'), L.blockDepth);
    gl.uniform1f(u('uRoomDepth'), L.roomDepth);
    gl.uniform1f(u('uBackDistortion'), L.backDistortion);
    gl.uniform1f(u('uGrout'), L.grout);
    gl.uniform1f(u('uBorder'), L.border);
    gl.uniform1f(u('uPlainShare'), L.plainShare);
    gl.uniform1f(u('uSeed'), L.seed);
    gl.uniform3fv(u('uWallTint'), hexToRgb(L.wallTint));
    gl.uniform1f(u('uBrightness'), L.brightness);
    gl.uniform1f(u('uLightThrough'), L.lightThrough);
    gl.uniform1f(u('uEnvBlur'), L.envBlur);
    gl.uniform3fv(u('uGlassTint'), hexToRgb(L.glassTint));
    gl.uniform1f(u('uTintAmount'), L.tintAmount);
    gl.uniform3fv(u('uGroutColor'), hexToRgb(L.groutColor));
    gl.uniform1f(u('uSpec'), L.spec);
    gl.uniform1f(u('uShininess'), L.shininess);
    gl.uniform1f(u('uFresnel'), L.fresnel);
    gl.uniform3f(u('uLightDir'), L.lightX, L.lightY, 1.0);
    gl.uniform1f(u('uSlant'), L.slant);
    gl.uniform1f(u('uNoise'), L.noise);
    const pal = PALETTES[L.colour];
    const panes = new Float32Array(24);
    if (pal) pal.cols.slice(0, 8).forEach((hex, i) => panes.set(hexToRgb(hex), i * 3));
    gl.uniform3fv(u('uBlockPal'), panes);
    gl.uniform1i(u('uBlockPalN'), pal ? Math.min(8, pal.cols.length) : 0);
    gl.uniform1f(u('uBlockTint'), L.colourAmount);

    // Cover-fit the scene onto the plane, zoomed a little so the parallax
    // never shows the texture's clamped edge.
    const zoom = 1 / 1.12;
    let sx = zoom, sy = zoom;
    if (this.envAspect > aspect) sx *= aspect / this.envAspect;
    else sy *= this.envAspect / aspect;
    gl.uniform2f(u('uEnvScale'), sx, sy);
    gl.uniform2f(u('uEnvOffset'), 0.5 - sx * 0.5, 0.5 - sy * 0.5);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteTexture(this.relief);
    gl.deleteTexture(this.env);
    gl.deleteProgram(this.program);
    // No loseContext here: React's dev-mode double mount reuses the same
    // canvas, and a context once lost stays lost for it.
  }
}
