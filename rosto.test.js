const test = require('node:test');
const assert = require('node:assert');
const R = require('./rosto.js');

const vetor = (x) => Array.from({ length: 128 }, (_, i) => (i === 0 ? x : 0));

test('decidir: reconhece, recusa desconhecido e fica em dúvida entre parecidos', () => {
  const alunos = [{ id: 'a', descritores: [vetor(0)] }, { id: 'b', descritores: [vetor(1)] }, { id: 'sem', descritores: null }];
  assert.deepStrictEqual(R.decidir(vetor(0.1), alunos), { id: 'a', d: 0.1 });
  assert.strictEqual(R.decidir(vetor(5), alunos), null); // longe de todos
  assert.deepStrictEqual(R.decidir(vetor(0.48), [{ id: 'a', descritores: [vetor(0)] }, { id: 'b', descritores: [vetor(0.98)] }]), { duvida: true });
  assert.strictEqual(R.decidir(vetor(0), []), null);
});

// 68 pontos: olhos em 36-47, nariz em 30
function pontos({ ab = 0.3, nariz = 0 } = {}) {
  const p = Array.from({ length: 68 }, () => ({ x: 0, y: 0 }));
  const olho = (i, cx) => { // largura 10, altura = ab * 10
    const h = ab * 10 / 2;
    [[-5, 0], [-2, -h], [2, -h], [5, 0], [2, h], [-2, h]].forEach(([x, y], k) => { p[i + k] = { x: cx + x, y: 50 + y }; });
  };
  olho(36, 30); olho(42, 70); p[30] = { x: 50 + nariz * 40, y: 70 };
  return p;
}

test('abertura do olho e giro da cabeça', () => {
  assert.ok(Math.abs(R.abertura(pontos({ ab: 0.3 })) - 0.3) < 0.01);
  assert.ok(Math.abs(R.giro(pontos())) < 0.01);
  assert.ok(Math.abs(R.giro(pontos({ nariz: 0.3 })) - 0.3) < 0.01);
});

test('prova de vida: foto parada não passa; piscar ou virar passa', () => {
  let v = R.novaVida();
  for (let i = 0; i < 20; i++) R.vida(v, 0.3, 0.02);
  assert.strictEqual(v.viva, false);
  v = R.novaVida(); [0.3, 0.3, 0.12, 0.3].forEach(ab => R.vida(v, ab, 0));
  assert.strictEqual(v.viva, true);
  v = R.novaVida(); [0, 0.1, 0.3].forEach(g => R.vida(v, 0.3, g));
  assert.strictEqual(v.viva, true);
  v = R.novaVida(); R.vida(v, 0.12, 0); R.vida(v, 0.3, 0); // começou de olho fechado: não conta
  assert.strictEqual(v.viva, false);
});

test('qualidade do rosto', () => {
  const ok = { largura: 300, larguraVideo: 1280, brilho: 120, giro: 0 };
  assert.strictEqual(R.qualidade(ok), null);
  assert.match(R.qualidade({ ...ok, largura: 100 }), /perto/);
  assert.match(R.qualidade({ ...ok, brilho: 30 }), /Pouca luz/);
  assert.match(R.qualidade({ ...ok, giro: 0.3 }), /de frente/);
});
