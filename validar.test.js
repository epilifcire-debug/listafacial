const test = require('node:test'), assert = require('node:assert');
const { cpfValido, dadosAluno, cnpjValido, dadosEmpresa, dadosAula, dadosTurma } = require('./validar');
const T = '7a1c2a3b-4d5e-4f60-8a9b-0c1d2e3f4a5b';
const E = '6f1c2a3b-4d5e-4f60-8a9b-0c1d2e3f4a5b';

test('CPF', () => {
  assert.ok(cpfValido('52998224725'));
  assert.ok(!cpfValido('52998224724'));   // dígito errado
  assert.ok(!cpfValido('11111111111'));   // repetido
  assert.ok(!cpfValido('5299822472'));    // curto
});

test('dados do aluno', () => {
  assert.deepStrictEqual(dadosAluno({ nome: '  Ana   Souza ', cpf: '529.982.247-25', celular: '(11) 98765-4321', empresa_id: E }),
    { nome: 'Ana Souza', cpf: '52998224725', celular: '11987654321', empresa_id: E, turma_id: null });
  assert.ok(dadosAluno({ nome: 'Ana Souza', cpf: '52998224725', celular: '11987654321' }).erro);  // sem empresa
  assert.ok(dadosAluno({ nome: 'Ana', cpf: '52998224725', celular: '11987654321' }).erro);        // sem sobrenome
  assert.ok(dadosAluno({ nome: 'Ana Souza', cpf: '52998224725', celular: '987654321' }).erro);    // sem DDD
  assert.ok(!dadosAluno({ nome: 'Ana Souza', cpf: '52998224725', celular: '1134567890', empresa_id: E }).erro);  // fixo com DDD
  assert.ok(dadosAluno({}).erro);
});

test('CNPJ e empresa', () => {
  assert.ok(cnpjValido('11222333000181'));
  assert.ok(!cnpjValido('11222333000182'));
  assert.ok(!cnpjValido('00000000000000'));
  assert.deepStrictEqual(dadosEmpresa({ nome: ' Acme  Ltda ', cnpj: '11.222.333/0001-81', responsavel: '' }), { nome: 'Acme Ltda', cnpj: '11222333000181', responsavel: null });
  assert.deepStrictEqual(dadosEmpresa({ nome: 'Acme' }), { nome: 'Acme', cnpj: null, responsavel: null });
  assert.ok(dadosEmpresa({ nome: 'Acme', cnpj: '123' }).erro);
  assert.ok(dadosEmpresa({ nome: '' }).erro);
});

test('aula', () => {
  assert.deepStrictEqual(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [3, 1, 1], hora: '07:30' }), { nome: 'Funcional', empresa_id: E, turma_id: null, dias: [1, 3], hora: '07:30', hora_fim: null, ativa: true });
  assert.strictEqual(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [1], hora: '07:00', hora_fim: '07:30' }).hora_fim, '07:30');
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [1], hora: '07:30', hora_fim: '07:30' }).erro);
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [1], hora: '07:30', hora_fim: '7:45' }).erro);
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [], hora: '07:30' }).erro);
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [7], hora: '07:30' }).erro);
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [1], hora: '24:00' }).erro);
  assert.ok(dadosAula({ nome: 'Funcional', empresa_id: 'x', dias: [1], hora: '07:00' }).erro);
  assert.strictEqual(dadosAula({ nome: 'Funcional', empresa_id: E, dias: [1], hora: '07:00', ativa: false }).ativa, false);
});

test('turma (opcional no aluno e na aula)', () => {
  assert.deepStrictEqual(dadosTurma({ nome: ' Turma  A ', empresa_id: E }), { nome: 'Turma A', empresa_id: E });
  assert.ok(dadosTurma({ nome: '', empresa_id: E }).erro);
  assert.ok(dadosTurma({ nome: 'A' }).erro);
  const aluno = { nome: 'Ana Souza', cpf: '52998224725', celular: '11987654321', empresa_id: E };
  assert.strictEqual(dadosAluno({ ...aluno, turma_id: '' }).turma_id, null);
  assert.strictEqual(dadosAluno({ ...aluno, turma_id: T }).turma_id, T);
  assert.ok(dadosAluno({ ...aluno, turma_id: 'x' }).erro);
  assert.strictEqual(dadosAula({ nome: 'Funcional', empresa_id: E, turma_id: T, dias: [1], hora: '07:00' }).turma_id, T);
});
