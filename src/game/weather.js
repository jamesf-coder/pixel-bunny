import { VIEW } from '../core/constants.js';
import { mulberry32 } from '../core/util.js';

// Purely cosmetic weather. Particles live in screen space: the camera moving
// should not drag rain sideways, and nothing here touches the simulation.
export const WEATHER_KINDS = ['rain', 'snow', 'wind'];

const COUNTS = { rain: 160, snow: 130, wind: 64 };

export class Weather {
  constructor(kind, seed = 1) {
    this.kind = kind;
    this.t = 0;
    this.rand = mulberry32(seed);
    this.particles = [];
    this.build();
  }

  static random(seed = Date.now() % 100000) {
    const r = mulberry32(seed);
    return new Weather(WEATHER_KINDS[Math.floor(r() * WEATHER_KINDS.length)], seed);
  }

  build() {
    const n = COUNTS[this.kind] || 0;
    for (let i = 0; i < n; i++) this.particles.push(this.spawn(true));
  }

  spawn(anywhere) {
    const w = VIEW.w, h = VIEW.h;
    const r = this.rand;
    const base = { x: r() * w, y: anywhere ? r() * h : -8 - r() * 20, phase: r() * Math.PI * 2 };
    if (this.kind === 'rain') {
      return { ...base, vy: 480 + r() * 240, vx: -50 - r() * 40, len: 9 + r() * 8 };
    }
    if (this.kind === 'snow') {
      return { ...base, vy: 16 + r() * 26, drift: 8 + r() * 16, size: r() < 0.25 ? 2 : 1 };
    }
    // wind: fast horizontal streaks and a few tumbling leaves
    const leaf = r() < 0.3;
    return {
      ...base,
      x: anywhere ? r() * w : -10 - r() * 40,
      y: r() * h,
      vx: 260 + r() * 280,
      vy: leaf ? 10 + r() * 18 : 0,
      len: leaf ? 0 : 16 + r() * 22,
      leaf,
    };
  }

  update(dt) {
    if (!this.particles.length) return;
    this.t += dt;
    const w = VIEW.w, h = VIEW.h;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (this.kind === 'snow') {
        p.y += p.vy * dt;
        p.x += Math.sin(this.t * 1.6 + p.phase) * p.drift * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (p.y > h + 12 || p.x < -30 || p.x > w + 30) this.particles[i] = this.spawn(false);
    }
  }

  draw(ctx) {
    const k = this.kind;
    ctx.save();
    if (k === 'rain') {
      ctx.fillStyle = 'rgba(32, 44, 80, 0.16)'; // wet, overcast tint
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      ctx.strokeStyle = 'rgba(168, 216, 234, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of this.particles) {
        ctx.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
        ctx.lineTo(Math.round(p.x + p.vx * 0.012) + 0.5, Math.round(p.y + p.len) + 0.5);
      }
      ctx.stroke();
    } else if (k === 'snow') {
      ctx.fillStyle = 'rgba(190, 215, 245, 0.10)';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      for (const p of this.particles) {
        ctx.fillStyle = p.size > 1 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(240, 248, 255, 0.75)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    } else {
      ctx.strokeStyle = 'rgba(247, 240, 232, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of this.particles) {
        if (p.leaf) continue;
        ctx.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
        ctx.lineTo(Math.round(p.x - p.len) + 0.5, Math.round(p.y) + 0.5);
      }
      ctx.stroke();
      // tumbling leaves
      for (const p of this.particles) {
        if (!p.leaf) continue;
        const wobble = Math.sin(this.t * 6 + p.phase);
        ctx.fillStyle = wobble > 0 ? 'rgba(99, 199, 106, 0.85)' : 'rgba(169, 120, 79, 0.85)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y + wobble * 3), 3, 2);
      }
    }
    ctx.restore();
  }
}
