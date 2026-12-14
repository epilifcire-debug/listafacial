// Servidor do Lista Facial: entrega os arquivos do app e guarda alunos/fotos/presenças no Postgres.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const SENHA = process.env.APP_SENHA;
if (!process.env.DATABASE_URL || !SENHA) { console.error('Defina DATABASE_URL e APP_SENHA'); process.exit(1); }

const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const TZ = "'America/Sao_Paulo'";

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream' };
const PERMITIDOS = /^\/(index\.html|face-api\.js|model\/[\w.-]+)$/; // só os arquivos do app, nada de server.js/.git

async function criarTabelas() {
  await db.query(`
    CREATE SCHEMA IF NOT EXISTS presenca;
    CREATE TABLE IF NOT EXISTS presenca.alunos (
      id uuid PRIMARY KEY,
      nome text NOT NULL,
      foto text NOT NULL,          -- JPEG pequeno em data URL
      descritores jsonb NOT NULL,  -- vetores de 128 números usados no reconhecimento
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS presenca.presencas (
      id serial PRIMARY KEY,
      aluno_id uuid NOT NULL REFERENCES presenca.alunos(id) ON DELETE CASCADE,
      nome text NOT NULL,
      data date NOT NULL,
      hora text NOT NULL,
      UNIQUE (aluno_id, data)
    );`);
}

const json = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > 1e6) { falha(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString() || '{}')); } catch (e) { falha(e); } });
  });
}

const senhaOk = req => {
  const a = Buffer.from(String(req.headers['x-senha'] || '')), b = Buffer.from(SENHA);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const descritoresValidos = d => Array.isArray(d) && d.length >= 1 && d.length <= 10 &&
  d.every(v => Array.isArray(v) && v.length === 128 && v.every(Number.isFinite));

async function api(req, res, url) {
  if (!senhaOk(req)) return json(res, 401, { erro: 'Senha incorreta' });
  const [, , recurso, id] = url.split('/'); // /api/<recurso>/<id>
  const m = req.method;
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return json(res, 404, { erro: 'Não encontrado' });

  if (recurso === 'alunos' && m === 'GET' && !id) {
    const r = await db.query('SELECT id, nome, descritores FROM presenca.alunos ORDER BY nome');
    return json(res, 200, r.rows);
  }
  if (recurso === 'alunos' && m === 'GET' && id) {
    const r = await db.query('SELECT foto FROM presenca.alunos WHERE id = $1', [id]);
    return r.rows[0] ? json(res, 200, r.rows[0]) : json(res, 404, { erro: 'Não encontrado' });
  }
  if (recurso === 'alunos' && m === 'POST') {
    const { nome, foto, descritores } = await lerCorpo(req);
    if (typeof nome !== 'string' || !nome.trim() || nome.length > 100) return json(res, 400, { erro: 'Nome inválido' });
    if (typeof foto !== 'string' || !foto.startsWith('data:image/jpeg;base64,')) return json(res, 400, { erro: 'Foto inválida' });
    if (!descritoresValidos(descritores)) return json(res, 400, { erro: 'Rosto inválido' });
    const novo = { id: crypto.randomUUID(), nome: nome.trim(), descritores };
    await db.query('INSERT INTO presenca.alunos (id, nome, foto, descritores) VALUES ($1, $2, $3, $4)',
      [novo.id, novo.nome, foto, JSON.stringify(descritores)]);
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

const servidor = http.createServer(async (req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url === '/health') return res.end('ok');
  if (url.startsWith('/api/')) {
    try { return await api(req, res, url); }
    catch (e) { console.error(e); return json(res, 500, { erro: 'Erro no servidor' }); }
  }
  const rota = url === '/' ? '/index.html' : url;
  if (!PERMITIDOS.test(rota) || rota.includes('..')) { res.writeHead(404); return res.end('Não encontrado'); }
  const arq = path.join(ROOT, rota);
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'Content-Length': st.size });
    fs.createReadStream(arq).pipe(res);
  });
});

criarTabelas()
  .then(() => servidor.listen(PORT, () => console.log(`Lista Facial em http://localhost:${PORT}`)))
  .catch(e => { console.error('Falha ao preparar o banco:', e.message); process.exit(1); });
