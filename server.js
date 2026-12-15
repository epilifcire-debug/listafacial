// Servidor do Lista Facial: entrega os arquivos do app e guarda alunos/fotos/presenças no Postgres.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { dadosAluno } = require('./validar');
const { Pool } = require('pg');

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

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8' };
const PERMITIDOS = /^\/(index\.html|alunos\.html|login\.html|erro\.html|estilo\.css|onda\.js|pwa\.js|sw\.js|manifest\.webmanifest|face-api\.js|(model|img)\/[\w.-]+)$/;
const PAGINAS_PROTEGIDAS = ['/index.html', '/alunos.html']; // só os arquivos do app, nada de server.js/.git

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
    CREATE UNIQUE INDEX IF NOT EXISTS alunos_cpf ON presenca.alunos (cpf);`);
}

const json = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > 1e6) { falha(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString() || '{}')); } catch (e) { falha(e); } });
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

  if (recurso === 'alunos' && m === 'GET' && !id) {
    const r = await db.query('SELECT id, nome, cpf, celular, descritores FROM presenca.alunos ORDER BY nome');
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
    try {
      const r = await db.query('UPDATE presenca.alunos SET nome = $2, cpf = $3, celular = $4 WHERE id = $1', [id, d.nome, d.cpf, d.celular]);
      if (!r.rowCount) return json(res, 404, { erro: 'Não encontrado' });
    } catch (e) { if (e.code === '23505') return json(res, 409, { erro: 'Este CPF já está cadastrado em outro aluno.' }); throw e; }
    await db.query('UPDATE presenca.presencas SET nome = $2 WHERE aluno_id = $1', [id, d.nome]);
    return json(res, 200, d);
  }
  if (recurso === 'alunos' && m === 'PUT' && id && sub === 'rosto') {
    const { foto, descritores } = await lerCorpo(req);
    if (typeof foto !== 'string' || !foto.startsWith('data:image/jpeg;base64,')) return json(res, 400, { erro: 'Foto inválida' });
    if (!descritoresValidos(descritores)) return json(res, 400, { erro: 'Rosto inválido' });
    const r = await db.query('UPDATE presenca.alunos SET foto = $2, descritores = $3 WHERE id = $1', [id, foto, JSON.stringify(descritores)]);
    if (!r.rowCount) return json(res, 404, { erro: 'Não encontrado' });
    return json(res, 200, { ok: true });
  }
  if (recurso === 'alunos' && m === 'POST' && !id) {
    const d = dadosAluno(await lerCorpo(req));
    if (d.erro) return json(res, 400, d);
    const novo = { id: crypto.randomUUID(), ...d, descritores: null };
    try {
      await db.query('INSERT INTO presenca.alunos (id, nome, cpf, celular) VALUES ($1, $2, $3, $4)', [novo.id, d.nome, d.cpf, d.celular]);
    } catch (e) { if (e.code === '23505') return json(res, 409, { erro: 'Este CPF já está cadastrado.' }); throw e; }
    return json(res, 201, novo);
  }
  if (recurso === 'alunos' && m === 'DELETE' && id) {
    await db.query('DELETE FROM presenca.alunos WHERE id = $1', [id]);
    return json(res, 200, { ok: true });
  }
  if (recurso === 'presencas' && m === 'GET') {
    const data = new URL(req.url, 'http://x').searchParams.get('data');
    const r = data
      ? await db.query("SELECT aluno_id, nome, to_char(data, 'YYYY-MM-DD') data, hora FROM presenca.presencas WHERE data = $1 ORDER BY hora", [data])
      : await db.query("SELECT aluno_id, nome, to_char(data, 'YYYY-MM-DD') data, hora FROM presenca.presencas ORDER BY data, hora");
    return json(res, 200, r.rows);
  }
  if (recurso === 'presencas' && m === 'POST') {
    const { aluno_id } = await lerCorpo(req);
    // data e hora do servidor no fuso de Brasília; 1 presença por aluno por dia
    const r = await db.query(`
      INSERT INTO presenca.presencas (aluno_id, nome, data, hora)
      SELECT id, nome, (now() AT TIME ZONE ${TZ})::date, to_char(now() AT TIME ZONE ${TZ}, 'HH24:MI')
      FROM presenca.alunos WHERE id = $1
      ON CONFLICT (aluno_id, data) DO NOTHING
      RETURNING aluno_id, nome, to_char(data, 'YYYY-MM-DD') data, hora`, [aluno_id]);
    return json(res, 200, { nova: r.rowCount === 1, presenca: r.rows[0] });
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
    catch (e) { console.error(e); return json(res, 500, { erro: 'Erro no servidor' }); }
  }
  const rota = url === '/' ? '/index.html' : url;
  if (!PERMITIDOS.test(rota) || rota.includes('..')) return paginaErro(res, 404);
  if (PAGINAS_PROTEGIDAS.includes(rota) && !logado(req)) { res.writeHead(302, { Location: '/login.html' }); return res.end(); }
  const arq = path.join(ROOT, rota);
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) return paginaErro(res, 404);
    const tipo = TIPOS[path.extname(arq)] || 'application/octet-stream';
    if (arq.endsWith('.html') || rota === '/sw.js') { // páginas e service worker levam a versão do package.json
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
  .then(() => servidor.listen(PORT, () => console.log(`Lista Facial em http://localhost:${PORT}`)))
  .catch(e => { console.error('Falha ao preparar o banco:', e.message); process.exit(1); });
