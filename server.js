// Servidor do Avalie360: entrega os arquivos do app e guarda alunos/fotos/presenças no Postgres.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { dadosAluno, dadosEmpresa, dadosAula, dadosTurma, UUID } = require('./validar');
const { Pool } = require('pg');
const { lerRosto } = require('./leitor');
const { dist } = require('./rosto');

const ROOT = __dirname;
const VERSAO = require('./package.json').version; // aparece no rodapé das telas e no cache do service worker
const PORT = process.env.PORT || 3000;
// Só dois usuários, senhas nas variáveis de ambiente.
const USUARIOS = {
  ericfilipe: { senha: process.env.SENHA_ERICFILIPE, papel: 'Admin master' },
  thiagopersonal: { senha: process.env.SENHA_THIAGOPERSONAL, papel: 'Admin' },
};
if (!process.env.DATABASE_URL || Object.values(USUARIOS).some(u => !u.senha)) {
  console.error('Defina DATABASE_URL, SENHA_ERICFILIPE e SENHA_THIAGOPERSONAL'); process.exit(1);
}

const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const TZ = "'America/Sao_Paulo'";
const SEM_AULA = '00000000-0000-0000-0000-000000000000'; // presença registrada sem aula escolhida

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8' };
const PERMITIDOS = /^\/(index\.html|alunos\.html|empresas\.html|aulas\.html|turmas\.html|relatorio\.html|comum\.js|rosto\.js|tema\.js|login\.html|erro\.html|estilo\.css|onda\.js|pwa\.js|sw\.js|manifest\.webmanifest|face-api\.js|(model|img)\/[\w.-]+)$/;
const PAGINAS_PROTEGIDAS = ['/index.html', '/alunos.html', '/empresas.html', '/aulas.html', '/turmas.html', '/relatorio.html']; // só os arquivos do app, nada de server.js/.git

async function criarTabelas() {
  await db.query(`
    CREATE SCHEMA IF NOT EXISTS presenca;
    CREATE TABLE IF NOT EXISTS presenca.alunos (
      id uuid PRIMARY KEY,
      nome text NOT NULL,
      foto text,                   -- JPEG pequeno em data URL (o rosto é cadastrado depois)
      descritores jsonb,           -- vetores de 128 números usados no reconhecimento
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS presenca.presencas (
      id serial PRIMARY KEY,
      aluno_id uuid NOT NULL REFERENCES presenca.alunos(id) ON DELETE CASCADE,
      nome text NOT NULL,
      data date NOT NULL,
      hora text NOT NULL,
      UNIQUE (aluno_id, data)
    );
    ALTER TABLE presenca.alunos ADD COLUMN IF NOT EXISTS cpf text, ADD COLUMN IF NOT EXISTS celular text,
      ALTER COLUMN foto DROP NOT NULL, ALTER COLUMN descritores DROP NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS alunos_cpf ON presenca.alunos (cpf);
    CREATE TABLE IF NOT EXISTS presenca.empresas (
      id uuid PRIMARY KEY,
      nome text NOT NULL,
      cnpj text,
      responsavel text,
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS empresas_cnpj ON presenca.empresas (cnpj);
    CREATE TABLE IF NOT EXISTS presenca.aulas (
      id uuid PRIMARY KEY,
      nome text NOT NULL,
      empresa_id uuid NOT NULL REFERENCES presenca.empresas(id),
      dias int[] NOT NULL,          -- dias da semana: 0 = domingo ... 6 = sábado
      hora text NOT NULL,           -- HH:MM
      ativa boolean NOT NULL DEFAULT true,
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE presenca.alunos ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES presenca.empresas(id);
    CREATE TABLE IF NOT EXISTS presenca.turmas (
      id uuid PRIMARY KEY,
      nome text NOT NULL,
      empresa_id uuid NOT NULL REFERENCES presenca.empresas(id),
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS turmas_nome ON presenca.turmas (empresa_id, lower(nome));
    -- turma é opcional no aluno e na aula; excluir a turma só desfaz a ligação
    ALTER TABLE presenca.alunos ADD COLUMN IF NOT EXISTS turma_id uuid REFERENCES presenca.turmas(id) ON DELETE SET NULL;
    ALTER TABLE presenca.aulas ADD COLUMN IF NOT EXISTS hora_fim text;
    ALTER TABLE presenca.aulas ADD COLUMN IF NOT EXISTS turma_id uuid REFERENCES presenca.turmas(id) ON DELETE SET NULL;
    ALTER TABLE presenca.presencas ADD COLUMN IF NOT EXISTS aula_id uuid REFERENCES presenca.aulas(id);
    -- 1 presença por aluno por dia e por aula (antes era só por dia)
    ALTER TABLE presenca.presencas DROP CONSTRAINT IF EXISTS presencas_aluno_id_data_key;
    CREATE UNIQUE INDEX IF NOT EXISTS presencas_unica ON presenca.presencas (aluno_id, data, (coalesce(aula_id, '${SEM_AULA}'::uuid)));`);
}

// Cadastros simples (empresas e aulas): listar, criar, alterar e excluir.
const CADASTROS = {
  empresas: { valida: dadosEmpresa, campos: ['nome', 'cnpj', 'responsavel'], ordem: 'nome',
    extra: ', (SELECT count(*) FROM presenca.alunos a WHERE a.empresa_id = empresas.id)::int alunos',
    repetido: 'Este CNPJ já está cadastrado.', emUso: 'A empresa tem alunos ou aulas. Mude-os de empresa antes de excluir.' },
  turmas: { valida: dadosTurma, campos: ['nome', 'empresa_id'], editaveis: ['nome'], ordem: 'nome',
    extra: ', (SELECT count(*) FROM presenca.alunos a WHERE a.turma_id = turmas.id)::int alunos',
    repetido: 'Já existe uma turma com esse nome nesta empresa.', emUso: '' },
  aulas: { valida: dadosAula, campos: ['nome', 'empresa_id', 'turma_id', 'dias', 'hora', 'hora_fim', 'ativa'], ordem: 'ativa DESC, hora, nome',
    repetido: 'Aula repetida.', emUso: 'Esta aula já tem presenças registradas. Marque como encerrada em vez de excluir.' },
};
// A turma escolhida precisa ser da mesma empresa do aluno ou da aula.
const turmaDaEmpresa = async d => !d.turma_id ||
  (await db.query('SELECT 1 FROM presenca.turmas WHERE id = $1 AND empresa_id = $2', [d.turma_id, d.empresa_id])).rowCount > 0;
const ERRO_TURMA = { erro: 'A turma escolhida não é desta empresa.' };

async function cadastro(req, res, recurso, id) {
  const t = CADASTROS[recurso], m = req.method, cols = t.campos.join(', ');
  try {
    if (m === 'GET' && !id) return json(res, 200, (await db.query(`SELECT id, ${cols}${t.extra || ''} FROM presenca.${recurso} ORDER BY ${t.ordem}`)).rows);
    if (m === 'DELETE' && id) {
      const r = await db.query(`DELETE FROM presenca.${recurso} WHERE id = $1`, [id]);
      return r.rowCount ? json(res, 200, { ok: true }) : json(res, 404, { erro: 'Não encontrado' });
    }
    if ((m === 'POST' && !id) || (m === 'PATCH' && id)) {
      const d = t.valida(await lerCorpo(req));
      if (d.erro) return json(res, 400, d);
      if (!await turmaDaEmpresa(d)) return json(res, 400, ERRO_TURMA);
      const vals = t.campos.map(c => d[c]);
      if (m === 'POST') {
        const novo = { id: crypto.randomUUID(), ...d };
        await db.query(`INSERT INTO presenca.${recurso} (id, ${cols}) VALUES ($1, ${t.campos.map((_, i) => '$' + (i + 2))})`, [novo.id, ...vals]);
        return json(res, 201, novo);
      }
      const ed = t.editaveis || t.campos;
      const r = await db.query(`UPDATE presenca.${recurso} SET ${ed.map((c, i) => `${c} = $${i + 2}`)} WHERE id = $1 RETURNING id, ${cols}`, [id, ...ed.map(c => d[c])]);
      return r.rowCount ? json(res, 200, r.rows[0]) : json(res, 404, { erro: 'Não encontrado' });
    }
  } catch (e) {
    if (e.code === '23505') return json(res, 409, { erro: t.repetido });
    if (e.code === '23503') return json(res, 409, { erro: m === 'DELETE' ? t.emUso : 'Empresa não encontrada. Recarregue a página.' });
    throw e;
  }
  return json(res, 404, { erro: 'Não encontrado' });
}

const json = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    const erro = (status, msg) => Object.assign(new Error(msg), { status });
    // grande demais: para de guardar mas lê até o fim, para conseguir responder 413 (cortar a conexão vira "erro de rede" no celular)
    req.on('data', c => { tam += c.length; if (tam <= 1e6) partes.push(c); });
    req.on('end', () => {
      if (tam > 1e6) return falha(erro(413, 'Dados grandes demais.'));
      let d;
      try { d = JSON.parse(Buffer.concat(partes).toString() || '{}'); } catch { return falha(erro(400, 'Dados inválidos.')); }
      // corpo "null", lista ou número quebrava a leitura dos campos e virava erro 500
      if (!d || typeof d !== 'object' || Array.isArray(d)) return falha(erro(400, 'Dados inválidos.'));
      ok(d);
    });
  });
}

const iguais = (x, y) => { const a = Buffer.from(String(x)), b = Buffer.from(String(y)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
// sessão = usuario.HMAC(senha do usuário): trocar a senha de alguém desloga só essa pessoa
const token = u => u + '.' + crypto.createHmac('sha256', USUARIOS[u].senha).update('sessao-lista-facial:' + u).digest('hex');
const logado = req => {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)sessao=([a-z]+)\.([0-9a-f]+)/);
  return m && Object.hasOwn(USUARIOS, m[1]) && iguais(m[1] + '.' + m[2], token(m[1])) ? m[1] : null;
};
const COOKIE = 'HttpOnly; Secure; SameSite=Strict; Path=/';

const curto = d => JSON.stringify(d.map(v => v.map(x => Math.round(x * 1e4) / 1e4)));
const descritoresValidos = d => Array.isArray(d) && d.length >= 1 && d.length <= 10 &&
  d.every(v => Array.isArray(v) && v.length === 128 && v.every(Number.isFinite));

async function api(req, res, url) {
  const [, , recurso, id, sub] = url.split('/'); // /api/<recurso>/<id>/<sub>
  const m = req.method;
  if (recurso === 'login' && m === 'POST') {
    const { usuario, senha } = await lerCorpo(req);
    const u = String(usuario || '').trim().toLowerCase();
    if (!Object.hasOwn(USUARIOS, u) || !iguais(senha || '', USUARIOS[u].senha)) {
      await new Promise(r => setTimeout(r, 1000)); // freia tentativas de adivinhar
      return json(res, 401, { erro: 'Usuário ou senha incorretos' });
    }
    res.setHeader('Set-Cookie', `sessao=${token(u)}; Max-Age=2592000; ${COOKIE}`);
    return json(res, 200, { ok: true });
  }
  if (recurso === 'logout') { res.setHeader('Set-Cookie', `sessao=; Max-Age=0; ${COOKIE}`); return json(res, 200, { ok: true }); }
  const quem = logado(req);
  if (!quem) return json(res, 401, { erro: 'Faça login' });
  if (recurso === 'eu') return json(res, 200, { usuario: quem, papel: USUARIOS[quem].papel });
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return json(res, 404, { erro: 'Não encontrado' });
  if (Object.hasOwn(CADASTROS, recurso)) return cadastro(req, res, recurso, id);
  if (recurso === 'ler-rosto' && m === 'POST' && !id) {
    // cadastro/troca de foto: lê o rosto aqui e avisa se parece com alguém já cadastrado
    const { foto, ignorar = null } = await lerCorpo(req);
    if (typeof foto !== 'string' || !foto.startsWith('data:image/jpeg;base64,')) return json(res, 400, { erro: 'Foto inválida' });
    const r = await lerRosto(Buffer.from(foto.slice(23), 'base64'));
    const outros = (await db.query('SELECT nome, descritores FROM presenca.alunos WHERE descritores IS NOT NULL AND id IS DISTINCT FROM $1::uuid',
      [UUID.test(String(ignorar)) ? ignorar : null])).rows;
    const p = outros.map(a => ({ nome: a.nome, d: Math.min(...a.descritores.map(x => dist(x, r.descritores[0]))) })).sort((x, y) => x.d - y.d)[0];
    return json(res, 200, { ...r, parecido: p && p.d < 0.5 ? p.nome : null });
  }

  if (recurso === 'alunos' && m === 'GET' && !id) {
    // ?aula=ID (chamada): dados do rosto só de quem é da aula (turma dela, ou sem turma na mesma empresa); os outros vêm sem rosto
    const q = new URL(req.url, 'http://x').searchParams, aula = q.get('aula') || null, semRosto = q.get('rosto') === 'nao';
    if (aula && !UUID.test(aula)) return json(res, 400, { erro: 'Aula inválida' });
    const r = await db.query(`SELECT al.id, al.nome, al.cpf, al.celular, al.empresa_id, al.turma_id, al.descritores IS NOT NULL tem_rosto,
      CASE WHEN $2 THEN NULL WHEN $1::uuid IS NULL OR EXISTS (SELECT 1 FROM presenca.aulas a WHERE a.id = $1 AND a.empresa_id = al.empresa_id
        AND (a.turma_id IS NULL OR al.turma_id IS NULL OR a.turma_id = al.turma_id)) THEN al.descritores END descritores
      FROM presenca.alunos al ORDER BY al.nome`, [aula, semRosto]);
    return json(res, 200, r.rows);
  }
  if (recurso === 'alunos' && m === 'GET' && sub === 'foto') {
    const r = await db.query('SELECT foto FROM presenca.alunos WHERE id = $1', [id]);
    if (!r.rows[0]?.foto) return json(res, 404, { erro: 'Não encontrado' });
    const img = Buffer.from(r.rows[0].foto.split(',')[1], 'base64');
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': img.length, 'Cache-Control': 'private, no-store' });
    return res.end(img);
  }
  if (recurso === 'alunos' && m === 'PATCH' && id && !sub) {
    const d = dadosAluno(await lerCorpo(req));
    if (d.erro) return json(res, 400, d);
    if (!await turmaDaEmpresa(d)) return json(res, 400, ERRO_TURMA);
    try {
      const r = await db.query('UPDATE presenca.alunos SET nome = $2, cpf = $3, celular = $4, empresa_id = $5, turma_id = $6 WHERE id = $1', [id, d.nome, d.cpf, d.celular, d.empresa_id, d.turma_id]);
      if (!r.rowCount) return json(res, 404, { erro: 'Não encontrado' });
    } catch (e) {
      if (e.code === '23505') return json(res, 409, { erro: 'Este CPF já está cadastrado em outro aluno.' });
      if (e.code === '23503') return json(res, 409, { erro: 'Empresa não encontrada. Recarregue a página.' });
      throw e;
    }
    await db.query('UPDATE presenca.presencas SET nome = $2 WHERE aluno_id = $1', [id, d.nome]);
    return json(res, 200, d);
  }
  if (recurso === 'alunos' && m === 'POST' && id && sub === 'descritor') {
    // leitura bem segura na chamada: guarda o rosto novo. Mantém os 5 do cadastro e troca o aprendido mais antigo (máx. 10)
    const { descritor } = await lerCorpo(req);
    if (!descritoresValidos([descritor])) return json(res, 400, { erro: 'Rosto inválido' });
    const r = await db.query(`UPDATE presenca.alunos SET descritores = CASE WHEN jsonb_array_length(descritores) < 10 THEN descritores
        ELSE (SELECT jsonb_agg(e ORDER BY i) FROM jsonb_array_elements(descritores) WITH ORDINALITY t(e, i) WHERE i <> 6) END || jsonb_build_array($2::jsonb)
      WHERE id = $1 AND descritores IS NOT NULL RETURNING jsonb_array_length(descritores) n`, [id, curto([descritor]).slice(1, -1)]);
    if (!r.rowCount) return json(res, 404, { erro: 'Não encontrado' });
    return json(res, 200, { n: r.rows[0].n });
  }
  if (recurso === 'alunos' && m === 'PUT' && id && sub === 'rosto') {
    const { foto, descritores } = await lerCorpo(req);
    if (typeof foto !== 'string' || !foto.startsWith('data:image/jpeg;base64,')) return json(res, 400, { erro: 'Foto inválida' });
    if (!descritoresValidos(descritores)) return json(res, 400, { erro: 'Rosto inválido' });
    const r = await db.query('UPDATE presenca.alunos SET foto = $2, descritores = $3 WHERE id = $1', [id, foto, curto(descritores)]);
    if (!r.rowCount) return json(res, 404, { erro: 'Não encontrado' });
    return json(res, 200, { ok: true });
  }
  if (recurso === 'alunos' && m === 'POST' && !id) {
    const d = dadosAluno(await lerCorpo(req));
    if (d.erro) return json(res, 400, d);
    if (!await turmaDaEmpresa(d)) return json(res, 400, ERRO_TURMA);
    const novo = { id: crypto.randomUUID(), ...d, descritores: null };
    try {
      await db.query('INSERT INTO presenca.alunos (id, nome, cpf, celular, empresa_id, turma_id) VALUES ($1, $2, $3, $4, $5, $6)', [novo.id, d.nome, d.cpf, d.celular, d.empresa_id, d.turma_id]);
    } catch (e) {
      if (e.code === '23505') return json(res, 409, { erro: 'Este CPF já está cadastrado.' });
      if (e.code === '23503') return json(res, 409, { erro: 'Empresa não encontrada. Recarregue a página.' });
      throw e;
    }
    return json(res, 201, novo);
  }
  if (recurso === 'alunos' && m === 'DELETE' && id) {
    await db.query('DELETE FROM presenca.alunos WHERE id = $1', [id]);
    return json(res, 200, { ok: true });
  }
  if (recurso === 'presencas' && m === 'GET') {
    const data = new URL(req.url, 'http://x').searchParams.get('data');
    if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return json(res, 400, { erro: 'Data inválida' });
    const sql = `SELECT p.aluno_id, p.nome, to_char(p.data, 'YYYY-MM-DD') data, p.hora, p.aula_id, a.nome || ' ' || a.hora aula
      FROM presenca.presencas p LEFT JOIN presenca.aulas a ON a.id = p.aula_id`;
    const r = data ? await db.query(sql + ' WHERE p.data = $1 ORDER BY p.hora', [data]) : await db.query(sql + ' ORDER BY p.data, p.hora');
    return json(res, 200, r.rows);
  }
  if (recurso === 'presencas' && m === 'POST') {
    const { aluno_id, aula_id = null } = await lerCorpo(req);
    if (!UUID.test(String(aluno_id)) || (aula_id !== null && !UUID.test(String(aula_id)))) return json(res, 400, { erro: 'Dados inválidos' });
    if (aula_id) { // aluno precisa ser da empresa da aula e da turma dela (aula ou aluno sem turma: vale a empresa toda)
      const ok = await db.query(`SELECT 1 FROM presenca.alunos al JOIN presenca.aulas a ON a.id = $2
        WHERE al.id = $1 AND al.empresa_id = a.empresa_id AND (a.turma_id IS NULL OR al.turma_id IS NULL OR al.turma_id = a.turma_id)`, [aluno_id, aula_id]);
      if (!ok.rowCount) return json(res, 409, { erro: 'Aluno não é da turma ou da empresa desta aula.' });
    }
    // data e hora do servidor no fuso de Brasília; 1 presença por aluno, por dia, por aula
    try {
      const r = await db.query(`
        INSERT INTO presenca.presencas (aluno_id, nome, data, hora, aula_id)
        SELECT id, nome, (now() AT TIME ZONE ${TZ})::date, to_char(now() AT TIME ZONE ${TZ}, 'HH24:MI'), $2
        FROM presenca.alunos WHERE id = $1
        ON CONFLICT (aluno_id, data, (coalesce(aula_id, '${SEM_AULA}'::uuid))) DO NOTHING
        RETURNING aluno_id, nome, to_char(data, 'YYYY-MM-DD') data, hora, aula_id`, [aluno_id, aula_id]);
      return json(res, 200, { nova: r.rowCount === 1, presenca: r.rows[0] });
    } catch (e) { if (e.code === '23503') return json(res, 409, { erro: 'Aula não encontrada. Recarregue a página.' }); throw e; }
  }
  if (recurso === 'relatorio' && m === 'GET') {
    // Frequência do mês por empresa (e turma, se escolhida): aulas realizadas = dias em que cada aula teve presença.
    // Aluno com turma conta as aulas da turma dele e as aulas sem turma; aluno sem turma conta todas as aulas da empresa.
    const q = new URL(req.url, 'http://x').searchParams, mes = q.get('mes'), empresa = q.get('empresa'), turma = q.get('turma') || null;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '') || !UUID.test(empresa || '')) return json(res, 400, { erro: 'Escolha o mês e a empresa.' });
    if (turma && !UUID.test(turma)) return json(res, 400, { erro: 'Turma inválida.' });
    const e = (await db.query('SELECT nome, cnpj, responsavel FROM presenca.empresas WHERE id = $1', [empresa])).rows[0];
    if (!e) return json(res, 404, { erro: 'Empresa não encontrada.' });
    const realizadas = `SELECT DISTINCT p.aula_id, p.data, a.turma_id, a.nome, a.hora, a.hora_fim
      FROM presenca.presencas p JOIN presenca.aulas a ON a.id = p.aula_id
      WHERE a.empresa_id = $1 AND p.data >= ($2 || '-01')::date AND p.data < ($2 || '-01')::date + interval '1 month'`;
    const daTurma = (r, tid) => `(${tid} IS NULL OR ${r}.turma_id IS NULL OR ${r}.turma_id = ${tid})`;
    const aulas = (await db.query(`
      SELECT to_char(r.data, 'YYYY-MM-DD') data, r.nome, r.hora, r.hora_fim, t.nome turma
      FROM (${realizadas}) r LEFT JOIN presenca.turmas t ON t.id = r.turma_id
      WHERE ${daTurma('r', '$3::uuid')} ORDER BY r.data, r.hora`, [empresa, mes, turma])).rows;
    const alunos = (await db.query(`
      WITH r AS (${realizadas})
      SELECT al.nome, al.cpf, t.nome turma,
        (SELECT count(*) FROM r WHERE ${daTurma('r', 'al.turma_id')})::int aulas,
        (SELECT count(*) FROM presenca.presencas p JOIN r ON r.aula_id = p.aula_id AND r.data = p.data
          WHERE p.aluno_id = al.id AND ${daTurma('r', 'al.turma_id')})::int presencas
      FROM presenca.alunos al LEFT JOIN presenca.turmas t ON t.id = al.turma_id
      WHERE al.empresa_id = $1 AND ($3::uuid IS NULL OR al.turma_id = $3)
      ORDER BY t.nome NULLS LAST, al.nome`, [empresa, mes, turma])).rows;
    const tNome = turma ? (await db.query('SELECT nome FROM presenca.turmas WHERE id = $1 AND empresa_id = $2', [turma, empresa])).rows[0]?.nome : null;
    if (turma && !tNome) return json(res, 404, { erro: 'Turma não encontrada nesta empresa.' });
    return json(res, 200, { empresa: e, mes, turma: tNome, aulas, alunos });
  }
  json(res, 404, { erro: 'Não encontrado' });
}

// Página de erro do app (erro.html) com o tipo já preenchido.
const paginaErro = (res, status) => fs.readFile(path.join(ROOT, 'erro.html'), 'utf8', (err, html) => {
  if (err) { res.writeHead(status); return res.end('Erro ' + status); }
  res.writeHead(status, { 'Content-Type': TIPOS['.html'] });
  res.end(html.replace('__TIPO__', status).replaceAll('__VERSAO__', VERSAO));
});

const servidor = http.createServer(async (req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url === '/health') return res.end('ok');
  if (url.startsWith('/api/')) {
    try { return await api(req, res, url); }
    catch (e) { if (e.status) return json(res, e.status, { erro: e.message }); console.error(e); return json(res, 500, { erro: 'Erro no servidor' }); }
  }
  const rota = url === '/' ? '/index.html' : url;
  if (!PERMITIDOS.test(rota) || rota.includes('..')) return paginaErro(res, 404);
  if (PAGINAS_PROTEGIDAS.includes(rota) && !logado(req)) { res.writeHead(302, { Location: '/login.html' }); return res.end(); }
  const arq = path.join(ROOT, rota);
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) return paginaErro(res, 404);
    const tipo = TIPOS[path.extname(arq)] || 'application/octet-stream';
    if (arq.endsWith('.html') || rota === '/sw.js' || rota === '/manifest.webmanifest') { // páginas, service worker e manifest levam a versão (ícone novo no app instalado)
      return fs.readFile(arq, 'utf8', (e, txt) => {
        if (e) return paginaErro(res, 404);
        res.writeHead(200, { 'Content-Type': tipo }); res.end(txt.replaceAll('__VERSAO__', VERSAO));
      });
    }
    res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size });
    fs.createReadStream(arq).pipe(res);
  });
});

criarTabelas()
  .then(() => servidor.listen(PORT, () => console.log(`Avalie360 em http://localhost:${PORT}`)))
  .catch(e => { console.error('Falha ao preparar o banco:', e.message); process.exit(1); });
