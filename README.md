# Lista Facial

Lista de presença por reconhecimento facial. O reconhecimento roda no navegador; o servidor Node guarda os dados no Postgres.

- **Login:** usuário e senha, com a animação de onda do Wine Barbell Club. Usuários: `ericfilipe` (admin master) e `thiagopersonal` (admin). Sessão por cookie de 30 dias; trocar a senha de alguém desloga só essa pessoa.
- **Administrador Master inicial:** `ericfilipe`, com a senha da variável `SENHA_ERICFILIPE`. Não há tela de cadastro de usuários: os dois usuários ficam em `server.js`.
- **Visual e PWA:** padrão EFCsys com logo e cores da marca (plano visual em `ux-profile.md`, estilo em `estilo.css`); instalável como app (`manifest.webmanifest`, ícones em `img/`). Telas de erro 404/500/offline em `erro.html`.
- **Atualização:** a cada publicação, suba a `version` do `package.json` (correção → último número, função nova → do meio, mudança grande → primeiro). Ela aparece abaixo do "by: efcsys" em todas as telas e troca o cache do app; quem estiver com o app aberto vê "Nova versão disponível" e escolhe quando atualizar.
- **Alunos:** tela com foto e nome de cada aluno, busca, renomear e excluir.
- **Cadastro:** nome + 3 capturas do rosto.
- **Chamada:** câmera ligada, reconhece e registra presença (1 vez por dia por aluno).
- **Exportação:** CSV do dia / completo.
- **Dados:** alunos (nome, foto pequena, dados do rosto) e presenças ficam no Postgres, schema `presenca` (tabelas criadas sozinhas ao iniciar).

## Variáveis de ambiente
- `DATABASE_URL`: conexão do Postgres.
- `SENHA_ERICFILIPE`: senha do usuário ericfilipe.
- `SENHA_THIAGOPERSONAL`: senha do usuário thiagopersonal.
- `PORT`: porta (padrão 3000).

## Rodar
```
npm install
DATABASE_URL=postgres://... SENHA_ERICFILIPE=... SENHA_THIAGOPERSONAL=... npm start
```
Abre em http://localhost:3000 (porta pela variável `PORT`). Health check: `/health`.

## Publicar
A câmera exige **https**. Funciona como app Node (Shard Cloud, Render, etc. — há `Dockerfile`) (precisa de Postgres).

## Atenção
- Rosto é dado biométrico (LGPD): colete autorização dos alunos.
- Ajuste `LIMIAR` em `index.html` (menor = mais rigoroso).
