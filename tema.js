// Modo noturno com o "Pixel Ícone" (efcsys-skills/efeitos-site): o sol se desfaz em pixels e vira lua no lugar.
// Carregado no <head> sem defer: aplica o tema salvo antes de desenhar a página (não pisca claro).
(() => {
  const CHAVE = 'tema', raiz = document.documentElement;
  try { if (localStorage.getItem(CHAVE) === 'dark') raiz.classList.add('dark'); } catch (e) {}

  // estilo do botão (vale também no login, que não usa estilo.css); brilho laranja no sol, azul na lua
  const css = document.createElement('style');
  css.textContent = `
.tema-pixel { position: relative; flex: none; width: 44px; height: 44px; min-height: 0; padding: 0; margin: 0; border: 0; border-radius: 12px; background: none; box-shadow: none; cursor: pointer; display: grid; place-items: center; -webkit-tap-highlight-color: transparent; }
.tema-pixel:focus-visible { outline: 2px solid #fe3201; outline-offset: 2px; }
.tema-pixel__knob { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center;
  background: linear-gradient(160deg, #fff, #eef2fb);
  box-shadow: 0 3px 8px rgb(22 33 78 / .14), inset -2px -2px 0 #fe3201, 4px 3px 14px rgb(254 50 1 / .45);
  transition: background .7s, box-shadow .7s; }
.tema-pixel[data-escuro="true"] .tema-pixel__knob { background: linear-gradient(160deg, #2a3566, #151d44);
  box-shadow: 0 3px 8px rgb(0 0 0 / .45), inset 0 -2px 0 #7fa2f0, 0 5px 14px rgb(127 162 240 / .5); }
.tema-pixel canvas { width: 24px; height: 24px; image-rendering: pixelated; }
.tema-pixel--canto { position: fixed; top: 12px; right: 12px; z-index: 10; }
@media (prefers-reduced-motion: reduce) { .tema-pixel__knob { transition: none; } }`;
  document.head.append(css);

  const N = 16, CELL = 4, cx = 7.5, cy = 7.5;
  const COR_CLARO = [22, 33, 78], COR_ESCURO = [255, 255, 255]; // pixels: azul-marinho do logo / branco
  const mapa = fn => { const p = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fn(x, y)) p.push([x, y]); return p; };
  const SOL = mapa((x, y) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d <= 3.2) return true;
    const raio = Math.abs(dx) < .6 || Math.abs(dy) < .6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < .6;
    return raio && d >= 5 && d <= 7;
  });
  const LUA = mapa((x, y) => (Math.hypot(x - 6.5, y - 8.5) <= 5.2 && Math.hypot(x - 9.5, y - 6) > 4.3)
    || (x === 13 && y >= 1 && y <= 5) || (y === 3 && x >= 11 && x <= 15) || (x === 11 && y === 7));

  function montar() {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tema-pixel'; btn.setAttribute('role', 'switch'); btn.setAttribute('aria-label', 'Modo noturno');
    btn.innerHTML = '<span class="tema-pixel__knob"><canvas width="64" height="64"></canvas></span>';
    const ctx = btn.querySelector('canvas').getContext('2d');
    const menos = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const lerp = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const desenhar = (pts, cor) => {
      ctx.clearRect(0, 0, 64, 64); ctx.fillStyle = `rgb(${cor})`;
      for (const p of pts) { ctx.globalAlpha = p[2] ?? 1; ctx.fillRect(p[0] * CELL, p[1] * CELL, CELL - .5, CELL - .5); }
      ctx.globalAlpha = 1;
    };
    const estado = escuro => { btn.setAttribute('aria-checked', escuro); btn.dataset.escuro = escuro; };
    function morph(de, para, paraEscuro) {
      cancelAnimationFrame(raf);
      const c0 = paraEscuro ? COR_CLARO : COR_ESCURO, c1 = paraEscuro ? COR_ESCURO : COR_CLARO;
      if (menos) return desenhar(para, c1);
      const n = Math.max(de.length, para.length);
      const parts = Array.from({ length: n }, (_, i) => {
        const ang = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6;
        return { a: de[i % de.length], b: para[i % para.length], s: [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r],
          atraso: Math.random() * .25, some: i >= para.length, surge: i >= de.length };
      });
      const inicio = performance.now();
      (function quadro(agora) {
        const T = Math.min(1, (agora - inicio) / 900);
        const cor = c0.map((v, i) => Math.round(lerp(v, c1[i], ease(T))));
        desenhar(parts.map(p => {
          const t = Math.min(1, Math.max(0, (T - p.atraso) / .75)), k = ease(t < .5 ? t * 2 : (t - .5) * 2);
          const [o, d] = t < .5 ? [p.a, p.s] : [p.s, p.b];
          return [lerp(o[0], d[0], k), lerp(o[1], d[1], k), p.some ? 1 - t : p.surge ? t : 1];
        }), cor);
        if (T < 1) raf = requestAnimationFrame(quadro); else desenhar(para, c1);
      })(inicio);
    }
    btn.onclick = () => {
      const escuro = raiz.classList.toggle('dark');
      try { localStorage.setItem(CHAVE, escuro ? 'dark' : 'light'); } catch (e) {}
      estado(escuro); morph(escuro ? SOL : LUA, escuro ? LUA : SOL, escuro);
    };
    const escuro = raiz.classList.contains('dark');
    estado(escuro); desenhar(escuro ? LUA : SOL, escuro ? COR_ESCURO : COR_CLARO);
    // no cabeçalho, ao lado do Sair; sem cabeçalho (login/erro), no canto da tela
    const sair = document.getElementById('sair');
    if (sair) sair.before(btn); else { btn.classList.add('tema-pixel--canto'); document.body.append(btn); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
