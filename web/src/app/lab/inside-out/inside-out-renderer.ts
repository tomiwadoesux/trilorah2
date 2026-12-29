/*
 * Turns a picture inside out. No blur and no copy scaled up behind: every
 * pixel is the picture's own, moved.
 *
 * Positions run -1..1 on each axis with 0 in the middle, so "how far out" is
 * 0 at the centre and 1 on the frame. Turning it is |out - turn|: at 0 the
 * picture is itself; as turn grows the centre opens outward and the reversed
 * picture grows inside it; at 1 the centre is on the frame and the frame's
 * edges meet in the middle.
 */

export type Fold = 'centre' | 'round' | 'corners';

export interface InsideOutLook {
  /** 0 = the picture as it is, 1 = fully inside out. */
  turn: number;
  /** centre: every edge travels in along its own line. corners: each quarter
      flips, so the four corners meet in the middle. round: the same as centre
      but measured in circles, so there are no creases along the diagonals. */
  fold: Fold;
  /** Share of the frame a picture on top covers (0 = none). The fold then
      starts at that picture's edge, so the two join with no jump. */
  hole: number;
}

const VERTEX = `#version 300 es
out vec2 p;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  p = corner * 2.0 - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 p;
out vec4 colour;
uniform sampler2D picture;
uniform float turn;
uniform float hole;
uniform int fold;
uniform vec2 crop;

void main() {
  vec2 q;
  if (fold == 2) {
    vec2 side = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
    q = side * abs(abs(p) - turn);
  } else if (fold == 1) {
    float out_ = max(length(p), 1e-5);
    q = p / out_ * abs(out_ - turn);
  } else {
    float out_ = max(max(abs(p.x), abs(p.y)), 1e-5);
    float past = max(0.0, (out_ - hole) / (1.0 - hole));
    q = p / out_ * abs(past - turn);
  }
  colour = vec4(texture(picture, q * crop * 0.5 + 0.5).rgb, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed');
  return shader;
}

export function createInsideOut(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;

  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed');
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());

  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = { turn: at('turn'), hole: at('hole'), fold: at('fold'), crop: at('crop') };

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  let pictureRatio = 0;

  return {
    setPicture(image: HTMLImageElement) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      pictureRatio = image.naturalWidth / image.naturalHeight;
    },
    /** Draws at the canvas's own size on the page, or at `size` pixels. */
    draw(look: InsideOutLook, size?: { width: number; height: number }) {
      if (!pictureRatio) return;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, size?.width ?? Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, size?.height ?? Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      /* Same crop as object-fit: cover, so it lines up with the <img> on top. */
      const frameRatio = width / height;
      gl.uniform2f(uniforms.crop, Math.min(1, frameRatio / pictureRatio), Math.min(1, pictureRatio / frameRatio));
      gl.uniform1f(uniforms.turn, look.turn);
      gl.uniform1f(uniforms.hole, look.hole);
      gl.uniform1i(uniforms.fold, ['centre', 'round', 'corners'].indexOf(look.fold));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
