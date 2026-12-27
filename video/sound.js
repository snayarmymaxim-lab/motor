// Звук просмотра: тот же сведённый поток, что и в готовом файле. Кусочки ставятся в очередь заранее
// по точным часам звуковой карты, поэтому между ними нет пауз, а песню никогда не перематывает на ходу.
import { mix, RATE } from './audio.js';

const AHEAD = 2.5; // столько секунд звука всегда лежит в запасе
export class Stream {
  constructor(ctx, items, total, from) {
    this.ctx = ctx; this.from = from; this.base = null; this.nodes = new Set(); this.queue = []; this.off = false; this.ready = false; this.end = from; this.late = 0;
    this.out = ctx.createGain(); this.out.connect(ctx.destination);
    if (items.length && from < total) this.pump(mix(items, total, from)); else this.ready = true;
  }
  async pump(it) {
    try {
      for (;;) {
        const r = await it.next(); if (this.off || r.done) break;
        const { ch, n, t } = r.value, b = this.ctx.createBuffer(2, n, RATE); b.copyToChannel(ch[0], 0); b.copyToChannel(ch[1], 1);
        this.end = t + n / RATE; if (this.base == null) this.queue.push([t, b]); else this.put(t, b);
        if (this.end - this.from >= .9) this.ready = true;
        while (!this.off && this.end - (this.base == null ? this.from : this.ctx.currentTime - this.base) > AHEAD) await new Promise((k) => setTimeout(k, 120));
        if (this.off) break;
      }
    } catch (e) { console.warn('Звук просмотра', e); this.error = e; } finally { this.ready = true; it.return().catch(() => {}); }
  }
  begin(base) { this.base = base; for (const [t, b] of this.queue) this.put(t, b); this.queue = []; } // base: когда по часам звука был нулевой момент ролика
  put(t, b) {
    const now = this.ctx.currentTime + .005; let at = this.base + t, skip = 0;
    if (at < now) { skip = now - at; at = now; this.late++; if (skip >= b.duration) return; }
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.out); s.onended = () => { s.disconnect(); this.nodes.delete(s); }; this.nodes.add(s); s.start(at, skip);
  }
  stop(at) {
    this.off = true; const now = this.ctx.currentTime, w = at && at > now ? at : now;
    this.out.gain.setValueAtTime(1, w); this.out.gain.linearRampToValueAtTime(0, w + .012); // без щелчка
    setTimeout(() => { for (const s of this.nodes) try { s.stop(); } catch (e) { /* уже */ } this.out.disconnect(); }, (w - now) * 1000 + 60);
  }
}
