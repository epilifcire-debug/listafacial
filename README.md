# Lista Facial

Lista de presença por reconhecimento facial. Página web estática: tudo roda no navegador, sem servidor.

- **Cadastro:** nome + 3 capturas do rosto.
- **Chamada:** câmera ligada, reconhece e registra presença (1 vez por dia por aluno).
- **Exportação:** CSV do dia / completo, e backup JSON.

## Rodar (Node, sem dependências)
```
npm start
```
Abre em http://localhost:3000 (porta pela variável `PORT`). Health check: `/health`.

## Publicar
A câmera exige **https**. Funciona como app Node (Shard Cloud, Render, etc. — há `Dockerfile`) ou em qualquer hospedagem estática (GitHub Pages, Vercel, Netlify).

## Atenção
- Dados ficam no navegador do aparelho (localStorage). Faça backup.
- Rosto é dado biométrico (LGPD): colete autorização dos alunos.
- Ajuste `LIMIAR` em `index.html` (menor = mais rigoroso).
