# Lista Facial

Lista de presença por reconhecimento facial. O reconhecimento roda no navegador; o servidor Node guarda os dados no Postgres.

- **Login:** usuário e senha, com a animação de onda do Wine Barbell Club. Usuários: `ericfilipe` (admin master) e `thiagopersonal` (admin). Sessão por cookie de 30 dias; trocar a senha de alguém desloga só essa pessoa.
- **Visual e PWA:** logo e cores da marca (azul-marinho, azul, turquesa) em `img/`; instalável como app (`manifest.webmanifest`, ícones em `img/`).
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
