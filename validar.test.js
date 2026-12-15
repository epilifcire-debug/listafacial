const test = require('node:test'), assert = require('node:assert');
const { cpfValido, dadosAluno } = require('./validar');

test('CPF', () => {
  assert.ok(cpfValido('52998224725'));
  assert.ok(!cpfValido('52998224724'));   // dígito errado
  assert.ok(!cpfValido('11111111111'));   // repetido
  assert.ok(!cpfValido('5299822472'));    // curto
});

test('dados do aluno', () => {
  assert.deepStrictEqual(dadosAluno({ nome: '  Ana   Souza ', cpf: '529.982.247-25', celular: '(11) 98765-4321' }),
    { nome: 'Ana Souza', cpf: '52998224725', celular: '11987654321' });
  assert.ok(dadosAluno({ nome: 'Ana', cpf: '52998224725', celular: '11987654321' }).erro);        // sem sobrenome
  assert.ok(dadosAluno({ nome: 'Ana Souza', cpf: '52998224725', celular: '987654321' }).erro);    // sem DDD
  assert.ok(!dadosAluno({ nome: 'Ana Souza', cpf: '52998224725', celular: '1134567890' }).erro);  // fixo com DDD
  assert.ok(dadosAluno({}).erro);
});
