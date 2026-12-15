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
function dadosAluno({ nome, cpf, celular, empresa_id, turma_id = null } = {}) {
  nome = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : '';
  cpf = soDigitos(cpf); celular = soDigitos(celular);
  if (!/\S+ \S+/.test(nome) || nome.length > 100) return { erro: 'Digite o nome completo (nome e sobrenome).' };
  if (!cpfValido(cpf)) return { erro: 'CPF inválido. Confira os 11 números.' };
  if (!/^[1-9]{2}9?\d{8}$/.test(celular)) return { erro: 'Celular inválido. Use DDD + número.' };
  if (!UUID.test(String(empresa_id))) return { erro: 'Escolha a empresa do aluno.' };
  if (!turmaOk(turma_id)) return { erro: 'Turma inválida.' };
  return { nome, cpf, celular, empresa_id, turma_id: turma_id || null };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const turmaOk = t => t === null || t === undefined || t === '' || UUID.test(String(t)); // turma é opcional
const texto = v => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';

function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

// Empresa: nome obrigatório; CNPJ e responsável opcionais.
function dadosEmpresa({ nome, cnpj, responsavel } = {}) {
  nome = texto(nome); responsavel = texto(responsavel); cnpj = soDigitos(cnpj);
  if (nome.length < 2 || nome.length > 100) return { erro: 'Digite o nome da empresa.' };
  if (cnpj && !cnpjValido(cnpj)) return { erro: 'CNPJ inválido. Confira os 14 números.' };
  if (responsavel.length > 100) return { erro: 'Nome do responsável muito longo.' };
  return { nome, cnpj: cnpj || null, responsavel: responsavel || null };
}

// Aula: nome, empresa, dias da semana (0 = domingo ... 6 = sábado) e período (início e fim; fim vazio só em aula antiga).
function dadosAula({ nome, empresa_id, turma_id = null, dias, hora, hora_fim = null, ativa = true } = {}) {
  nome = texto(nome);
  if (nome.length < 2 || nome.length > 60) return { erro: 'Digite o nome da aula.' };
  if (!UUID.test(String(empresa_id))) return { erro: 'Escolha a empresa da aula.' };
  if (!Array.isArray(dias) || !dias.length || !dias.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return { erro: 'Escolha pelo menos um dia da semana.' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(hora))) return { erro: 'Horário inválido. Use HH:MM.' };
  if (hora_fim && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(hora_fim))) return { erro: 'Horário de fim inválido. Use HH:MM.' };
  if (hora_fim && hora_fim <= hora) return { erro: 'O horário de fim deve ser depois do início.' };
  if (!turmaOk(turma_id)) return { erro: 'Turma inválida.' };
  return { nome, empresa_id, turma_id: turma_id || null, dias: [...new Set(dias)].sort(), hora, hora_fim: hora_fim || null, ativa: ativa !== false };
}

// Turma: nome e empresa (a empresa não muda depois de criada).
function dadosTurma({ nome, empresa_id } = {}) {
  nome = texto(nome);
  if (nome.length < 1 || nome.length > 60) return { erro: 'Digite o nome da turma.' };
  if (!UUID.test(String(empresa_id))) return { erro: 'Escolha a empresa da turma.' };
  return { nome, empresa_id };
}

module.exports = { cpfValido, dadosAluno, cnpjValido, dadosEmpresa, dadosAula, dadosTurma, UUID };
