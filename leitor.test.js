// Leitura do rosto no servidor: imagem sem rosto e arquivo que não é foto voltam erro 400 com a mensagem para o admin.
const test = require('node:test');
const assert = require('node:assert');
const jpeg = require('jpeg-js');
const { lerRosto } = require('./leitor');

test('foto sem rosto', async () => {
  const w = 320, h = 240, data = Buffer.alloc(w * h * 4, 200); // cinza liso
  const foto = jpeg.encode({ data, width: w, height: h }, 80).data;
  await assert.rejects(lerRosto(foto), e => e.status === 400 && /Não encontrei um rosto/.test(e.message));
});

test('arquivo que não é foto', async () => {
  await assert.rejects(lerRosto(Buffer.from('não é jpeg')), e => e.status === 400 && /abrir esta imagem/.test(e.message));
});
