// Validação dos dados do aluno (usada pelo servidor; testada em validar.test.js).
const soDigitos = v => String(v ?? '').replace(/\D/g, '');

function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  for (const n of [9, 10]) { // os dois dígitos verificadores
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    if ((s * 10) % 11 % 10 !== Number(c[n])) return false;
  }
  return true;
}

// Devolve { nome, cpf, celular } limpos, ou { erro } com a mensagem para o admin.
function dadosAluno({ nome, cpf, celular } = {}) {
  nome = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : '';
  cpf = soDigitos(cpf); celular = soDigitos(celular);
  if (!/\S+ \S+/.test(nome) || nome.length > 100) return { erro: 'Digite o nome completo (nome e sobrenome).' };
  if (!cpfValido(cpf)) return { erro: 'CPF inválido. Confira os 11 números.' };
  if (!/^[1-9]{2}9?\d{8}$/.test(celular)) return { erro: 'Celular inválido. Use DDD + número.' };
  return { nome, cpf, celular };
}

module.exports = { cpfValido, dadosAluno };
