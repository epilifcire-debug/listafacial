// Regras do leitor facial (sem depender do navegador): quem é, se a foto está boa e se é gente de verdade.
const ROSTO = (() => {
  const LIMIAR = 0.5;   // distância máxima para ser a mesma pessoa (menor = mais rigoroso)
  const MARGEM = 0.06;  // o 2º mais parecido precisa estar pelo menos isso mais longe; senão é dúvida
  const QUADROS = 3;    // quadros seguidos com o mesmo aluno antes de marcar
  const APRENDER = 0.35; // leitura bem segura: guarda o rosto para reconhecer melhor depois

  const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
  const ponto = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const centro = pts => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

  // alunos: [{id, descritores}] → {id, d} | {duvida: true} | null (ninguém)
  function decidir(desc, alunos) {
    let b1 = null, b2 = Infinity;
    for (const a of alunos) {
      if (!a.descritores) continue;
      const d = Math.min(...a.descritores.map(x => dist(desc, x)));
      if (!b1 || d < b1.d) { if (b1) b2 = b1.d; b1 = { id: a.id, d }; } else if (d < b2) b2 = d;
    }
    if (!b1 || b1.d >= LIMIAR) return null;
    return b2 - b1.d < MARGEM ? { duvida: true } : b1;
  }

  // abertura do olho (6 pontos do contorno): cai perto de 0,1 quando pisca, fica ~0,3 aberto
  const olho = e => (ponto(e[1], e[5]) + ponto(e[2], e[4])) / (2 * ponto(e[0], e[3]));
  const abertura = pts => (olho(pts.slice(36, 42)) + olho(pts.slice(42, 48))) / 2;
  // giro da cabeça: nariz em relação ao meio dos olhos (0 = de frente). Foto inclinada não muda isso.
  function giro(pts) {
    const e = centro(pts.slice(36, 42)), d = centro(pts.slice(42, 48));
    return (pts[30].x - (e.x + d.x) / 2) / ponto(e, d);
  }

  // rosto bom para identificar? → null ou o que pedir ao aluno
  function qualidade({ largura, larguraVideo, brilho, giro: g }) {
    if (largura < larguraVideo * 0.18) return 'Chegue mais perto da câmera.';
    if (brilho < 60) return 'Pouca luz no rosto. Procure um lugar mais claro.';
    if (brilho > 225) return 'Luz demais no rosto. Saia da frente da luz forte.';
    if (Math.abs(g) > 0.15) return 'Olhe de frente para a câmera.';
    return null;
  }

  // prova de vida: piscar (olho aberto → fechado → aberto) ou virar um pouco a cabeça
  const novaVida = () => ({ aberto: false, fechou: false, viva: false });
  function vida(v, ab, g) {
    if (Math.abs(g) > 0.22) v.viva = true;
    if (ab > 0.26) { if (v.fechou) v.viva = true; v.aberto = true; }
    else if (ab < 0.2 && v.aberto) v.fechou = true;
    return v;
  }

  return { LIMIAR, MARGEM, QUADROS, APRENDER, dist, decidir, abertura, giro, qualidade, novaVida, vida };
})();
if (typeof module !== 'undefined') module.exports = ROSTO;
