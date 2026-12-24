// Each dimension is in CSS pixels. The controls sit on the upper plate.
// Only the lower plate and the dark glass grow as the reading changes.
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const ease = (x: number) => 1 - Math.pow(1 - x, 4);
type Stop = [number, string];

export function mountCasting(ui: HTMLElement, fitWindow?: (height: number) => void) {
  const canvas = ui.querySelector<HTMLCanvasElement>('.housing')!;
  const c = canvas.getContext('2d')!;
  const area = ui.querySelector<HTMLElement>('.sr-content')!;
  const detail = area.querySelector<HTMLElement>('.detail')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const set = (k: string, v: string) => ui.style.setProperty('--' + k, v);
  const look = { speed: 390, rim: 1, reading: 19, shift: 0 };
  const steel: Stop[] = [
    [0, '#514f50'],
    [0.042, '#a19e9c'],
    [0.083, '#3b3b3c'],
    [0.124, '#c5c3bf'],
    [0.162, '#fffff9'],
    [0.213, '#8d8c8e'],
    [0.256, '#474645'],
    [0.299, '#dad9d9'],
    [0.374, '#8a8988'],
    [0.423, '#edebe9'],
    [0.52, '#777779'],
    [0.63, '#f3f1ed'],
    [0.672, '#a5a3a0'],
    [0.716, '#535354'],
    [0.757, '#c7c4bf'],
    [0.789, '#fffffb'],
    [0.832, '#68686b'],
    [0.909, '#b5b4b0'],
    [0.97, '#454649'],
    [1, '#dad8d4'],
  ];
  let w = 0,
    gx = 0,
    gy = 0,
    gw = 0,
    r = 0,
    left = 0,
    bank = 0,
    base = 0,
    small = false,
    dpr = 2,
    extra = 0,
    raf = 0,
    grain: CanvasPattern | null = null,
    toolX = 0,
    dialY = 0;
  function gradient(x: number, y: number, X: number, Y: number, stops: Stop[]) {
    const g = c.createLinearGradient(x, y, X, Y);
    stops.forEach(([n, v]) => g.addColorStop(n, v));
    return g;
  }
  function brush() {
    if (grain) return grain;
    const o = document.createElement('canvas');
    o.width = 512;
    o.height = 360;
    const b = o.getContext('2d')!,
      img = b.createImageData(o.width, o.height);
    let seed = 693;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    for (let i = 0, k = 0; i < o.height; i++) {
      const line = (rnd() - 0.5) * 0.66;
      let v = 0;
      for (let j = 0; j < o.width; j++, k += 4) {
        if (j % 13 === 0) v = (rnd() - 0.5) * 0.62;
        const f = line + v + rnd() - 0.5;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = f < 0 ? 0 : 255;
        img.data[k + 3] = Math.abs(f) * 43;
      }
    }
    b.putImageData(img, 0, 0);
    grain = c.createPattern(o, 'repeat')!;
    grain?.setTransform(new DOMMatrix().scale(0.5, 0.5));
    return grain;
  }
  function arm() {
    const link = ui.querySelector<HTMLCanvasElement>('.neck')!,
      width = toolX + 65;
    link.width = Math.ceil(width * dpr);
    link.height = Math.round(282 * dpr);
    link.style.width = width + 'px';
    const g = link.getContext('2d')!;
    g.scale(dpr, dpr);
    g.translate(left, dialY + 105);
    g.rotate(Math.atan2(87 - dialY, toolX - left + 19));
    const span = Math.hypot(87 - dialY, toolX - left + 19),
      D = clamp(r * 0.72, 22, 39);
    const form = new Path2D();
    form.moveTo(5, -D);
    form.lineTo(r - 2, -D);
    form.bezierCurveTo(r + 18, -D, r + 18, -D * 0.65, span - 3, -D * 1.24);
    form.lineTo(span, 1.24 * D);
    form.bezierCurveTo(r + 22, D * 0.78, r + 15, D, 5, D);
    form.closePath();
    const cross = g.createLinearGradient(0, -D, 0, D);
    [
      '#47484a',
      '#fff',
      '#b8b8b5',
      '#77797a',
      '#d7d8d8',
      '#fdfcf9',
      '#bebfbd',
      '#706f6d',
      '#38393a',
      '#828281',
      '#1c1f1e',
    ].forEach((v, i) => cross.addColorStop(i / 10, v));
    g.fillStyle = cross;
    g.fill(form);
    g.strokeStyle = '#373837';
    g.stroke(form);
    g.clip(form);
    g.fillStyle = brush();
    g.fill(form);
    if (ui.dataset.ash === 'true') {
      g.fillStyle = '#12232188';
      g.fill(form);
    }
    const from = r + 8,
      core = span - r - 29;
    for (let i = 0; i < 2; i++) {
      const seam = new Path2D();
      const x = from + 5 + i * 5;
      seam.moveTo(x - 1, -D);
      seam.quadraticCurveTo(x + 7, 0, x, D);
      g.lineWidth = 2.2;
      g.strokeStyle = '#ffffffcc';
      g.stroke(seam);
      g.lineWidth = 1.1;
      g.strokeStyle = '#111714';
      g.stroke(seam);
    }
    const stripe = new Path2D();
    stripe.roundRect(from + 4, D * 0.49, Math.max(core - 2, 10), 5, 2.5);
    g.fillStyle = '#030f0b';
    g.fill(stripe);
    g.strokeStyle = '#ffffff77';
    g.stroke(stripe);
    const led = new Path2D();
    led.roundRect(from + 6, D * 0.49 + 1.3, Math.max(core - 6, 6), 2.2, 1.1);
    g.fillStyle = ui.dataset.mute === 'true' ? '#546058' : '#2aff93';
    g.shadowColor = g.fillStyle;
    g.shadowBlur = ui.dataset.mute === 'true' ? 0 : 5;
    g.fill(led);
  }
  function paint(amount: number) {
    const h = base + amount,
      t = clamp(amount / 132, 0, 1),
      a = t * t * (3 - 2 * t),
      x = gx,
      X = gx + gw,
      Y = gy + 126 + amount,
      H = h - 14;
    ui.style.height = h + 'px';
    area.style.clipPath = 'inset(0px 0px ' + (base - gy - 120) + 'px 0px)';
    if (ui.dataset.mode !== 'idle') {
      const appear = clamp((amount - (small ? 42 : 105)) / (small ? 60 : 26), 0, 1);
      area.style.setProperty('--rise', String(appear));
      area.style.setProperty('--intro', String(clamp((amount - 18) / 40, 0, 1)));
    }
    const W = Math.round(w * dpr),
      B = Math.ceil(h * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== B) canvas.height = B;
    c.setTransform(W / w, 0, 0, B / h, 0, 0);
    c.clearRect(0, 0, w, h);
    const shell = new Path2D(),
      glass = new Path2D(),
      band = gradient(0, 0, w, 11, steel),
      back = gradient(
        0,
        0,
        w,
        6,
        steel.map(([p, color], i) => [p, i % 3 === 2 ? '#28282a' : color]),
      );
    const fill = (path: Path2D, v: string | CanvasGradient | CanvasPattern) => {
        c.fillStyle = v;
        c.fill(path);
      },
      stroke = (path: Path2D, b: number, v: string | CanvasGradient) => {
        c.lineWidth = b;
        c.strokeStyle = v;
        c.stroke(path);
      };
    const top = gy - 9;
    if (!small) {
      shell.moveTo(toolX - 16, 84);
      shell.bezierCurveTo(toolX - 16, 30, toolX - 15, 9, toolX + 21, 9);
      shell.bezierCurveTo(toolX + 40, 9, gx - 3, top, gx + 24, top);
      shell.bezierCurveTo(w * 0.53, top + 1, X - 60, top + 1, X, top - 2);
      shell.bezierCurveTo(X + 45, top - 4, X + 40, 4, w - 82, 4);
      shell.bezierCurveTo(w - 20, 3, w - 4, 31, w - 4, 79);
      shell.bezierCurveTo(w - 4, 135, w - 22, 161, mix(w - 72, w - 47, a), mix(164, 158, a));
      const right = mix(X + 12, w - 87, a),
        l = toolX - 16;
      const bend = clamp(amount / 84, 0, 1),
        arm = (1 - bend) * (1 - bend) * 26,
        reach = 161 + Math.min(amount * 0.535, 43);
      const round = Math.min(amount * 0.465, 37);
      shell.bezierCurveTo(
        mix(w - 114, w - 78, a),
        mix(167, 162, a),
        right + arm,
        reach - Math.min(amount * 0.32, 31),
        right,
        reach,
      );
      if (H - round > reach + 0.01) shell.lineTo(right, H - round);
      shell.bezierCurveTo(
        right - arm,
        H - 0.39 * round,
        right - 19 - arm * 0.53,
        H,
        right - 40 - arm * 0.43,
        H,
      );
      shell.lineTo(l + 40, H);
      shell.bezierCurveTo(l + 10, H, l, H - 12, l, H - 37);
      shell.lineTo(l, 124);
      shell.bezierCurveTo(l, 111, l, 100, l, 84);

      shell.closePath();
      const tGlass = clamp((amount - 29) / 103, 0, 1),
        flare = tGlass * tGlass * (3 - 2 * tGlass);
      const R = 22,
        fl = mix(x, toolX - 2, flare),
        fr = mix(X, w - 101, flare),
        f = gy + 126;
      const grow = Math.min(78, amount * 0.97);
      const anchorY = f - 20 + grow * 0.14,
        finishY = f - 20 + grow;
      const frontY = anchorY + grow * 0.525,
        backY = finishY - grow * 0.5;
      glass.moveTo(x + R, gy);
      glass.lineTo(X - R, gy);
      glass.quadraticCurveTo(X, gy, X, gy + R);
      glass.lineTo(X, anchorY);
      glass.bezierCurveTo(X, frontY, fr, backY, fr, finishY);
      glass.lineTo(fr, Y - 20);
      glass.bezierCurveTo(fr, Y - 6, fr - 10, Y, fr - 24, Y);
      glass.lineTo(fl + 24, Y);
      glass.bezierCurveTo(fl + 10, Y, fl, Y - 6, fl, Y - 20);
      glass.lineTo(fl, finishY);
      glass.bezierCurveTo(fl, backY, x, frontY, x, anchorY);
      glass.lineTo(x, gy + R);
      glass.quadraticCurveTo(x, gy, x + R, gy);
      glass.closePath();
    } else {
      shell.moveTo(toolX - 10, 57);
      shell.quadraticCurveTo(toolX - 10, 5, toolX + 25, 5);
      shell.lineTo(w - 60, 5);
      shell.quadraticCurveTo(w - 4, 5, w - 4, 57);
      shell.lineTo(w - 4, H - 26);
      shell.quadraticCurveTo(w - 4, H, w - 31, H);
      shell.lineTo(30, H);
      shell.quadraticCurveTo(4, H, 4, H - 26);
      shell.lineTo(4, 190);
      shell.bezierCurveTo(4, 114, toolX - 10, 180, toolX - 10, 91);
      shell.closePath();
      glass.roundRect(x, gy, gw, Y - gy, 19);
    }
    c.lineJoin = 'round';
    for (let i = 7; i > 0; i -= 1) {
      c.save();
      c.translate(0, i);
      fill(shell, back);
      fill(shell, 'rgba(0,0,0,' + (0.25 + i * 0.082) + ')');
      stroke(shell, 1.3, '#19191acc');
      c.restore();
    }
    fill(shell, band);
    c.save();
    c.clip(shell);
    fill(
      shell,
      gradient(0, 4, 0, 167, [
        [0, '#ffffffd9'],
        [0.045, '#fffcf5a6'],
        [0.09, '#32313272'],
        [0.158, '#fff3'],
        [0.3, '#0004'],
        [0.5, '#ffffff12'],
        [0.64, '#ffffff5c'],
        [0.84, '#37333266'],
        [0.94, '#fff7'],
        [1, '#16141086'],
      ]),
    );

    fill(
      shell,
      gradient(0, 0, 0, h, [
        [0, '#e2ded820'],
        [0.65, '#ffffff00'],
        [0.96, '#16161244'],
        [1, '#eeeee970'],
      ]),
    );
    if (ui.dataset.ash === 'true') fill(shell, '#101e22a6');
    stroke(shell, 16, '#0003');
    stroke(shell, 14, '#fff8');
    stroke(shell, 11, '#0007');
    stroke(shell, 9, band);
    stroke(
      shell,
      7.5,
      gradient(0, 0, 0, h, [
        [0, '#fff9edce'],
        [0.23, '#2e2d2954'],
        [0.55, '#0806027e'],
        [0.85, '#fffc'],
        [1, '#fff'],
      ]),
    );
    stroke(shell, 4, back);
    stroke(shell, 2, '#fcfbf1aa');
    c.globalAlpha = look.rim;
    fill(shell, brush());
    c.globalAlpha = 1;
    for (const [cx, cy, sz] of [
      [toolX + 15, 9, 25],
      [X + 56, 6, 32],
      [w - 48, 161, 28],
      [w * 0.32, Y + 4, 30],
    ]) {
      const light = c.createRadialGradient(cx, cy, 0, cx, cy, sz);
      light.addColorStop(0, '#fffffdb8');
      light.addColorStop(1, '#fffff900');
      fill(shell, light);
    }
    c.restore();
    stroke(shell, 0.85, '#353633');
    stroke(glass, 13, '#fff9');
    stroke(glass, 11, back);
    stroke(glass, 9, '#14131191');
    stroke(glass, 6, '#141513');
    stroke(glass, 3, '#000');
    fill(
      glass,
      gradient(0, gy, 0, Y, [
        [0, '#020a08'],
        [0.12, '#0b1f16'],
        [0.48, '#05100d'],
        [0.86, '#06100e'],
        [1, '#101e18'],
      ]),
    );
    c.save();
    c.clip(glass);
    const lum = c.createRadialGradient(x + gw * 0.25, gy, 3, x + gw * 0.3, gy, gw);
    lum.addColorStop(0, '#ffffff0e');
    lum.addColorStop(0.53, '#090d0c00');
    lum.addColorStop(1, '#02110a77');
    fill(glass, lum);
    fill(
      glass,
      gradient(x, gy, x + 110, gy + 240, [
        [0, '#d0fffc12'],
        [0.38, '#caf6e802'],
        [0.39, '#0001'],
        [1, '#04291e19'],
      ]),
    );
    stroke(glass, 13, '#0004');
    stroke(glass, 6, '#0007');
    stroke(glass, 3, '#3e8f684d');
    const edge = gradient(x, gy, X, Y, [
      [0, '#fff'],
      [0.065, '#bfcfcf99'],
      [0.19, '#7bd1af27'],
      [0.37, '#80ff9f0c'],
      [0.83, '#1fc08039'],
      [1, '#c5ffefd4'],
    ]);
    stroke(glass, 2.8, edge);
    c.restore();
  }
  let destination = -1;
  function morph(instant = false) {
    if (!w) return;
    let target = 0;
    if (ui.dataset.mode !== 'idle') {
      const body = detail;
      target = Math.max(131, Math.ceil(body.getBoundingClientRect().height + 51));
    }
    if (!instant && target === destination) return;
    destination = target;
    // Grow the native window before the glass opens. Shrink only after the
    // last animation frame so the rounded edge never clips during a close.
    const offset = ui.parentElement!.offsetHeight - ui.offsetHeight;
    const height = Math.ceil(base + target + offset);
    if (target >= extra) fitWindow?.(height);
    const now = performance.now(),
      from = extra,
      delta = target - from;
    cancelAnimationFrame(raf);
    const dur =
      instant || motion.matches || Math.abs(delta) < 1
        ? 0
        : clamp(look.speed * Math.pow(Math.abs(delta) / 160, 0.23), 200, 500);
    function step(t: number) {
      const part = dur ? clamp((t - now) / dur, 0, 1) : 1;
      extra = from + delta * ease(part);
      paint(extra);
      if (part < 1) raf = requestAnimationFrame(step);
      else if (delta < 0) fitWindow?.(height);
    }
    step(now);
  }
  function place(force = false) {
    const width = ui.getBoundingClientRect().width;
    if (!width || (!force && Math.abs(w - width) < 0.2)) return;
    w = width;
    small = w < 572;
    const mini = small || w < 665,
      s = clamp((w - 572) / 143, 0, 1);
    const end = small ? 12 : 17;
    bank = small ? clamp((w - 168) * 0.86, 126, 196) : Math.round(mix(137, 166, s));
    const tw = small ? Math.round(clamp(w * 0.18, 53, 79)) : Math.round(mix(56, 64, s));
    const pad = small ? Math.max(5, (w - end - bank - tw - 24) * 0.11) : 10;
    const tx = small ? Math.round(w - end - bank - tw - pad) : Math.round(mix(106, 132, s));
    left = small ? Math.round(Math.min(75, tx * 0.46 + 5)) : Math.round(mix(54, 64, s));
    r = small ? Math.round(clamp((tx - 18) / 2, 27, 56)) : Math.round(mix(41, 50, s));
    toolX = tx;
    dialY = small ? Math.round(mix(27, 12, clamp((w - 276) / 120, 0, 1))) : Math.round(-1 + look.shift);
    set('dialy', dialY + 'px');
    ui.style.marginTop = r + 10 - dialY + 'px';
    gx = small ? 15 : tx + tw + 12;
    gy = small ? 161 : 21;
    gw = small ? w - 30 : w - end - bank - 12 - gx;
    base = gy + 154;
    dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    ui.dataset.small = String(mini);
    ui.dataset.short = String(r < 39);
    ui.dataset.tiny = String(gw < 273);
    Object.entries({
      gx,
      gy,
      gw,
      toolx: tx,
      toolw: tw,
      bank,
      end,
      dia: r * 2,
      dialx: left,
      btnfont: clamp(bank * 0.093, 12, 15.5),
      reftype: clamp((gw - 42) / 13, 16, 21),
      pad: clamp(gw * 0.029, 7, 13),
      copy: clamp(gw * 0.046, 14, 16),
      margin: small ? 31 : Math.max(125, tx + 15),
      reading: Math.min(look.reading, w < 380 ? 17 : 23),
    }).forEach(([k, v]) => set(k, v + 'px'));
    arm();
    morph(true);
  }

  let resizeFrame = 0;
  const resize = new ResizeObserver((entries) => {
    // Ignore our own height animation. The housing only depends on its width
    // and the intrinsic height of the current page inside the glass.
    if (!entries.some((e) => e.target === detail || Math.abs(e.contentRect.width - w) >= 0.2)) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      place();
      morph();
    });
  });
  resize.observe(ui);
  resize.observe(detail);
  const relayout = () => place(true);
  motion.addEventListener('change', relayout);
  place(true);
  return {
    refresh() {
      arm();
      paint(extra);
    },
    morph,
    destroy() {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeFrame);
      resize.disconnect();
      motion.removeEventListener('change', relayout);
    },
  };
}

// The level repaint never touches the metal housing.
export function mountMeter(ui: HTMLElement) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const ticks = ui.querySelector<HTMLElement>('.tick')!;
  const trace = ui.querySelector<HTMLCanvasElement>('.trace')!.getContext('2d')!;
  const set = (k: string, v: string) => ui.style.setProperty('--' + k, v);
  function traceSignal(value: number, t: number) {
    trace.clearRect(0, 0, 192, 128);
    if (!value) return;
    for (let j = 0; j < 5; j++) {
      trace.beginPath();
      const phase = 1.6 * t + j * 0.37;
      for (let x = 0; x <= 192; x += 1) {
        const y =
          72 +
          value *
            20 *
            (Math.sin(0.19 * x + phase) + 0.66 * Math.cos(x * 0.061 - t)) *
            Math.pow(Math.sin((Math.PI * x) / 192), 0.65) +
          j * 0.45;
        if (x === 0) trace.moveTo(x, y);
        else trace.lineTo(x, y);
      }
      trace.lineWidth = j === 0 ? 2.3 : 1.3;
      trace.strokeStyle = ['#deff9b', '#7effd4', '#9fffd699', '#88ffccbb', '#fff297aa'][j];
      trace.stroke();
    }
  }
  ticks.replaceChildren();
  for (let n = 0; n < 31; n++) {
    const f = document.createElement('i');
    f.style.setProperty('--a', -120 + 8 * n + 'deg');
    f.style.setProperty('--tick', n < 21 ? '#2affe0' : n < 25 ? '#abff79' : '#ffcf51');
    ticks.append(f);
  }
  let peak = 0,
    until = 0;
  return function meter(input: number) {
    const time = performance.now();
    const t = motion.matches ? 0 : time / 1000;
    const level = clamp(input, 0, 1);
    const count = Math.round(31 * level);
    if (!level || motion.matches || count >= peak) {
      peak = count;
      until = time + 480;
    } else if (time >= until) peak = Math.max(count, peak - 2);
    Array.from(ticks.children).forEach((tick, n) => {
      tick.classList.toggle('on', n < count);
      tick.classList.toggle('peak', n === peak - 1 && peak > count + 1);
    });
    set('peak', Math.max(0, Math.round((peak / 31) * 100) - 1) + '%');
    traceSignal(level, t);
    set('l', Math.round(level * 100) + '%');
  };
}
