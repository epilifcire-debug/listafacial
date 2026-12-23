// Leitura do rosto de uma foto no servidor (cadastro e troca de foto): o celular só reduz a foto e envia.
// Mesmo face-api/modelos do navegador, então os dados do rosto batem com os da chamada.
const path = require('path');
const fs = require('fs');
const tf = require('@tensorflow/tfjs');
require('@tensorflow/tfjs-backend-wasm');
const faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
const jpeg = require('jpeg-js');

const MAX_LADO = 1024; // o app envia no máximo 800 px; acima disso recusa (memória do servidor)
let pronto = null;
function carregar() {
  // modelos só sobem na 1ª foto: o servidor fica leve enquanto ninguém cadastra
  pronto = pronto || (async () => {
    await tf.setBackend('wasm'); await tf.ready();
    const dir = path.join(__dirname, 'model');
    for (const net of [faceapi.nets.ssdMobilenetv1, faceapi.nets.faceLandmark68Net, faceapi.nets.faceRecognitionNet]) {
      const manifesto = JSON.parse(fs.readFileSync(path.join(dir, net.getDefaultModelName() + '-weights_manifest.json')));
      const pesos = manifesto.flatMap(g => g.paths).map(p => new Uint8Array(fs.readFileSync(path.join(dir, p))));
      const tudo = new Uint8Array(pesos.reduce((s, p) => s + p.length, 0)); let o = 0;
      for (const p of pesos) { tudo.set(p, o); o += p.length; }
      net.loadFromWeightMap(tf.io.decodeWeights(tudo.buffer, manifesto.flatMap(g => g.weights)));
    }
  })().catch(e => { pronto = null; throw e; });
  return pronto;
}

const falha = msg => Object.assign(new Error(msg), { status: 400 });
let fila = Promise.resolve(); // uma foto por vez: segura o pico de memória no app de 512 MB/1 GB

// jpegBuffer → { box: {x, y, width, height}, descritores: [[128], [128]] } (2ª leitura com a foto espelhada)
function lerRosto(jpegBuffer) {
  const tarefa = fila.then(async () => {
    await carregar();
    let img;
    try { img = jpeg.decode(jpegBuffer, { useTArray: true, formatAsRGBA: false, maxResolutionInMP: 2, maxMemoryUsageInMB: 64 }); }
    catch { throw falha('Não consegui abrir esta imagem. Use uma foto JPG ou PNG.'); }
    if (Math.max(img.width, img.height) > MAX_LADO) throw falha('Foto grande demais.');
    const t = tf.tensor3d(img.data, [img.height, img.width, 3], 'int32'), m = tf.reverse(t, 1);
    try {
      const opts = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
      const rs = await faceapi.detectAllFaces(t, opts).withFaceLandmarks().withFaceDescriptors();
      if (!rs.length) throw falha('Não encontrei um rosto nesta foto. Use uma foto de frente e com boa luz.');
      if (rs.length > 1) throw falha('A foto tem mais de um rosto. Use uma foto só do aluno.');
      const r2 = await faceapi.detectSingleFace(m, opts).withFaceLandmarks().withFaceDescriptor();
      const { x, y, width, height } = rs[0].detection.box;
      return { box: { x, y, width, height }, descritores: [rs[0], r2].filter(Boolean).map(r => Array.from(r.descriptor)) };
    } finally { t.dispose(); m.dispose(); }
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

module.exports = { lerRosto };
