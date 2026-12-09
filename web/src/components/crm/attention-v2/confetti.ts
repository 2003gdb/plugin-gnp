// Calm brand-palette confetti burst for the Momento 2 Hito 1 completion (1 -> 0 urgent items).
// Strictly limited to the approved 5-color palette; zero external dependencies; cancellable RAF loop.

const BRAND_COLORS = ['#10b981', '#171717', '#f59e0b', '#0ea5e9', '#a3a3a3'] as const;
const PARTICLE_COUNT = 42;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  color: string;
  life: number;
  max: number;
}

function createParticles(width: number): Particle[] {
  return Array.from({ length: PARTICLE_COUNT }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
    const speed = 3 + Math.random() * 4.8;
    const colorIndex = Math.floor(Math.random() * BRAND_COLORS.length);
    return {
      x: width / 2 + (Math.random() - 0.5) * 70,
      y: 126,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      w: 4 + Math.random() * 3.5,
      h: 3 + Math.random() * 3.5,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.22,
      color: BRAND_COLORS[colorIndex] ?? '#10b981',
      life: 0,
      max: 62 + Math.random() * 30,
    };
  });
}

function drawFrame(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly particles: readonly Particle[];
  readonly width: number;
  readonly height: number;
}): number {
  const { ctx, particles, width, height } = params;
  ctx.clearRect(0, 0, width, height);
  let alive = 0;
  for (const p of particles) {
    p.life += 1;
    if (p.life >= p.max) continue;
    alive += 1;
    p.vy += 0.14;
    p.vx *= 0.985;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    const fadeStart = p.max * 0.65;
    const alpha = p.life > fadeStart ? 1 - (p.life - fadeStart) / (p.max * 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
  return alive;
}

/** Runs one confetti burst on `canvas` and returns a cancel cleanup function. */
export function runBrandConfetti(canvas: HTMLCanvasElement): () => void {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return () => undefined;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return () => undefined;

  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.scale(dpr, dpr);

  const particles = createParticles(rect.width);
  let frameId = 0;
  let cancelled = false;

  const step = (): void => {
    if (cancelled) return;
    const alive = drawFrame({ ctx, particles, width: rect.width, height: rect.height });
    if (alive > 0) {
      frameId = window.requestAnimationFrame(step);
    } else {
      ctx.clearRect(0, 0, rect.width, rect.height);
    }
  };
  frameId = window.requestAnimationFrame(step);

  return () => {
    cancelled = true;
    window.cancelAnimationFrame(frameId);
    ctx.clearRect(0, 0, rect.width, rect.height);
  };
}
