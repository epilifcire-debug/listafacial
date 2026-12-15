// Onda curva que cobre e recua (mesma do login do Wine Barbell Club, versão JS puro).
// ondaTela(onMeio): cobre a tela inteira, chama onMeio e recua.
// Ao trocar de página: chame ondaTela(() => location.href = ...) e, na página nova, ondaRevelar().
(function () {
  const ROWS = 32;
  const clamp = t => (t < 0 ? 0 : t > 1 ? 1 : t);
  const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

  function rowOffsets() {
    const a = Math.random() * Math.PI * 2;
    const raw = Array.from({ length: ROWS }, (_, i) => Math.sin(a + i * 0.1));
    const lo = Math.min(...raw), hi = Math.max(...raw);
    return raw.map(v => (hi === lo ? 0.5 : (v - lo) / (hi - lo)));
  }

  function forma(ta, tb, oa, ob, spread) {
    const x = (p, off) => 106 - 112 * ease(clamp((p - off * spread) / (1 - spread)));
    const a = clamp(ta * 2), b = clamp(tb * 2 - 1), ida = [], volta = [];
    for (let i = 0; i < ROWS; i++) {
      const y = ((i / (ROWS - 1)) * 102 - 1).toFixed(2);
      ida.push(`${x(a, oa[i]).toFixed(2)}% ${y}%`);
      volta.unshift(`${x(b, ob[i]).toFixed(2)}% ${y}%`);
    }
    return `polygon(${ida.concat(volta).join(',')})`;
  }

  function camada(pai, cor, z) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `position:absolute;inset:0;z-index:${z};pointer-events:none;background:${cor}`;
    pai.appendChild(el);
    return el;
  }

  // inicio: 0 = começa descoberto; 0.5 = começa com a tela já coberta (só recua)
  function ondaTela(onMeio = () => {}, { inicio = 0, duracao = 1300, spread = 0.38, onda = '#16214e', borda = '#3e6dcb' } = {}) {
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduzir) return Promise.resolve(inicio < 0.5 ? onMeio() : undefined);
    const tela = document.createElement('div');
    tela.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden';
    (document.body || document.documentElement).appendChild(tela);
    const b = camada(tela, borda, 1), o = camada(tela, onda, 2);
    const oa = rowOffsets(), ob = rowOffsets();
    let t0 = performance.now() - inicio * duracao, trocou = inicio >= 0.5;
    const pinta = t => { o.style.clipPath = forma(t, t, oa, ob, spread); b.style.clipPath = forma(t + 0.007, t - 0.007, oa, ob, spread); };
    pinta(inicio);
    return new Promise(fim => {
      (function quadro(agora) {
        const t = clamp((agora - t0) / duracao);
        pinta(t);
        if (!trocou && t >= 0.5) {
          trocou = true;
          const r = onMeio();
          if (r instanceof Promise) { // espera coberta e só depois recua
            const pausa = performance.now();
            r.finally(() => { t0 += performance.now() - pausa; requestAnimationFrame(quadro); });
            return;
          }
        }
        if (t < 1) return requestAnimationFrame(quadro);
        tela.remove(); fim();
      })(performance.now());
    });
  }

  window.ondaTela = ondaTela;
  // Na página nova: se veio de uma troca com onda, termina a onda recuando.
  window.ondaRevelar = () => {
    let veio = false;
    try { veio = sessionStorage.getItem('onda') === '1'; sessionStorage.removeItem('onda'); } catch { /* sem storage */ }
    if (veio) ondaTela(undefined, { inicio: 0.5 });
  };
  window.ondaIr = url => {
    try { sessionStorage.setItem('onda', '1'); } catch { /* sem storage */ }
    return ondaTela(() => { location.replace(url); return new Promise(() => {}); }); // segura coberta até a página trocar
  };
})();
