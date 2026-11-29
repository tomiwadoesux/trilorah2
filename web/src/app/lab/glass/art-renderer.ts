/*
 * Raw WebGL2 renderer for the glass art: one program, one float data
 * texture holding the shapes. preserveDrawingBuffer stays on so the canvas
 * can be saved as a PNG.
 */

import { ART_FRAG, ART_VERT } from './art-shaders';
import type { ArtPiece, ArtShape } from './art-compose';
import type { ArtLook } from './art-look';
import { hexToRgb } from './glass-look';

const MAX_SHAPES = 96;
const KIND: Record<ArtShape['kind'], number> = { rect: 0, circle: 1, ring: 2, tri: 3, line: 4 };
const FILL = { glass: 0, ink: 1, stripes: 2 } as const;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || (gl.isContextLost() ? 'context lost' : 'shader failed'));
  }
  return sh;
}

export function packShapes(shapes: ArtShape[]): { data: Float32Array; count: number } {
  const count = Math.min(MAX_SHAPES, shapes.length);
  const data = new Float32Array(MAX_SHAPES * 16);
  for (let i = 0; i < count; i++) {
    const s = shapes[i];
    const o = i * 16;
    const [r, g, b] = hexToRgb(s.color);
    data[o] = KIND[s.kind];
    data[o + 1] = 'fill' in s ? FILL[s.fill] : FILL.ink;
    data[o + 2] = 'tex' in s ? s.tex : 0;
    data[o + 3] = 'seed' in s ? s.seed : 0.5;
    switch (s.kind) {
      case 'rect': data.set([s.x, s.y, s.w / 2, s.h / 2, 0, 0, s.rot, 0], o + 4); break;
      case 'circle': data.set([s.x, s.y, s.r, 0, 0, 0, 0, 0], o + 4); break;
      case 'ring': data.set([s.x, s.y, s.r, s.t, 0, 0, 0, 0], o + 4); break;
      case 'tri': data.set([s.ax, s.ay, s.bx, s.by, s.cx, s.cy, 0, 0], o + 4); break;
      case 'line': data.set([s.x1, s.y1, s.x2, s.y2, 0, 0, s.t, 0], o + 4); break;
    }
    data[o + 12] = r; data[o + 13] = g; data[o + 14] = b; data[o + 15] = 1;
  }
  return { data, count };
}

export class ArtRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private shapesTex: WebGLTexture;
  private photoTex: WebGLTexture;
  private photoAspect = 0;   // 0 = no photo loaded
  photoAmt = 0;
  private count = 0;
  private width = 1;
  private height = 1;
  piece: ArtPiece;
  look: ArtLook;

  constructor(canvas: HTMLCanvasElement, piece: ArtPiece, look: ArtLook) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.piece = piece;
    this.look = look;
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, ART_VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, ART_FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    }
    this.program = program;
    gl.useProgram(program);
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(program, i)!;
      this.uniforms.set(info.name.replace('[0]', ''), gl.getUniformLocation(program, info.name));
    }
    this.shapesTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shapesTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.get('uShapes') ?? null, 0);
    this.photoTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([230, 224, 210, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.get('uPhoto') ?? null, 1);
    this.setPiece(piece);
  }

  setPiece(piece: ArtPiece) {
    this.piece = piece;
    const { data, count } = packShapes(piece.shapes);
    this.count = count;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shapesTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_SHAPES * 4, 1, 0, gl.RGBA, gl.FLOAT, data);
  }

  setPhoto(source: TexImageSource & { width: number; height: number }) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.photoAspect = source.width / source.height;
  }

  clearPhoto() { this.photoAspect = 0; }

  resize(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.gl.canvas.width = this.width;
    this.gl.canvas.height = this.height;
  }

  render(timeSec: number) {
    const gl = this.gl;
    const L = this.look;
    const u = (name: string) => this.uniforms.get(name) ?? null;
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shapesTex);
    gl.uniform2f(u('uRes'), this.width, this.height);
    gl.uniform1f(u('uTime'), timeSec);
    gl.uniform1f(u('uAspect'), this.piece.aspect);
    gl.uniform1i(u('uN'), this.count);
    gl.uniform3fv(u('uPaper'), hexToRgb(this.piece.paper));
    gl.uniform3fv(u('uInk'), hexToRgb(this.piece.ink));
    gl.uniform1f(u('uLead'), L.lead);
    gl.uniform1f(u('uTex'), L.texture);
    gl.uniform1f(u('uEdge'), L.edge);
    gl.uniform1f(u('uDensity'), L.density);
    gl.uniform1f(u('uGrain'), L.grain);
    gl.uniform1f(u('uVignette'), L.vignette);
    gl.uniform1f(u('uHour'), L.hour);
    gl.uniform1f(u('uCloud'), L.cloud);
    gl.uniform1f(u('uSun'), L.sun);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.uniform1f(u('uPhotoAmt'), this.photoAspect > 0 ? this.photoAmt : 0);
    // Cover-fit the photo onto the canvas.
    const pa = this.photoAspect || 1;
    const ca = this.piece.aspect;
    let sx = 1, sy = 1;
    if (pa > ca) sx = ca / pa; else sy = pa / ca;
    gl.uniform2f(u('uPhotoScale'), sx, sy);
    gl.uniform2f(u('uPhotoOffset'), (1 - sx) / 2, (1 - sy) / 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.deleteTexture(this.photoTex);
    this.gl.deleteTexture(this.shapesTex);
    this.gl.deleteProgram(this.program);
  }
}
