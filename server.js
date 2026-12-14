// Servidor estático sem dependências: entrega index.html, face-api.js e model/.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream' };
const PERMITIDOS = /^\/(index\.html|face-api\.js|model\/[\w.-]+)$/; // só os arquivos do app, nada de server.js/.git

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/health') return res.end('ok');
  const rota = url === '/' ? '/index.html' : url;
  if (!PERMITIDOS.test(rota) || rota.includes('..')) { res.writeHead(404); return res.end('Não encontrado'); }
  const arq = path.join(ROOT, rota);
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'Content-Length': st.size });
    fs.createReadStream(arq).pipe(res);
  });
}).listen(PORT, () => console.log(`Lista Facial em http://localhost:${PORT}`));
