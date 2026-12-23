# Avalie360 — Lista de presença facial

Lista de presença por reconhecimento facial. O reconhecimento da chamada roda no navegador; a foto do cadastro é lida no servidor (celular fraco não trava). O servidor Node guarda os dados no Postgres.

- **Login:** usuário e senha, com a animação de onda do Wine Barbell Club. Usuários: `ericfilipe` (admin master) e `thiagopersonal` (admin). Sessão por cookie de 30 dias; trocar a senha de alguém desloga só essa pessoa.
- **Administrador Master inicial:** `ericfilipe`, com a senha da variável `SENHA_ERICFILIPE`. Não há tela de cadastro de usuários: os dois usuários ficam em `server.js`.
- **Visual e PWA:** padrão EFCsys com logo e cores da marca (plano visual em `ux-profile.md`, estilo em `estilo.css`); instalável como app (`manifest.webmanifest`, ícones em `img/`). Telas de erro 404/500/offline em `erro.html`.
- **Atualização:** a cada publicação, suba a `version` do `package.json` (correção → último número, função nova → do meio, mudança grande → primeiro). Ela aparece abaixo do "by: efcsys" em todas as telas e troca o cache do app; quem estiver com o app aberto vê "Nova versão disponível" e escolhe quando atualizar.
- **Alunos:** o admin cadastra cada aluno com nome completo, CPF (validado, sem repetir) e celular. O aluno não tem conta nem acesso ao app. Tela com foto, dados, busca por nome ou CPF, editar e excluir.
- **Rosto:** pode entrar já no cadastro (foto tirada, selfie pela câmera da frente ou escolhida no celular, opcional) ou depois, pela câmera na tela de chamada (escolhe o aluno + 5 fotos guiadas em ângulos diferentes, mais preciso). Em "Editar" dá para trocar ou adicionar a foto. A foto do cadastro/edição é reduzida no celular e o rosto é lido no servidor (`leitor.js`, mesmo face-api e modelos do navegador, rota `POST /api/ler-rosto`), que também avisa se parece com alguém já cadastrado. Aluno sem rosto não é reconhecido na chamada.
- **Empresas:** tela de cadastro (nome, CNPJ e responsável opcionais). Todo aluno é ligado a uma empresa.
- **Turmas (opcional):** cada turma pertence a uma empresa. Aluno e aula podem ter turma; excluir a turma só desliga alunos e aulas dela.
- **Aulas:** tela de cadastro com nome, empresa, turma (opcional), dias da semana e período (ex.: 07:00 às 07:30); aula pode ser encerrada (sai da chamada, mantém o histórico).
- **Modo noturno:** botão Pixel Ícone (sol ↔ lua) no cabeçalho; a escolha fica salva no aparelho.
- **Chamada:** escolhe a aula (o app já sugere a de hoje mais perto do horário), inicia a chamada; a câmera fica desligada e cada aluno toca em "Registrar presença" (celular no tripé): a câmera abre, lê um aluno em até 12 s, registra a presença e fecha (1 vez por aluno, por dia, por aula). Aluno de outra turma ou empresa aparece em laranja e não é marcado (a tela e o servidor recusam); aluno sem turma e aula sem turma valem para a empresa toda. Câmera: frontal na chamada e traseira ao escolher um aluno para cadastrar o rosto; o botão sobre a imagem troca na hora (só aparece com mais de uma câmera). A chamada baixa os dados de rosto só dos alunos da aula escolhida (turma dela e sem turma da mesma empresa); os outros vêm só com o nome, para o cadastro de rosto.
- **Relatório mensal:** por empresa e mês sai uma folha por turma (cada turma é uma sede da empresa; ou só a turma escolhida), com a turma de cada aluno, e mostra presenças, faltas e frequência de cada aluno, com as aulas realizadas. Imprimir/salvar PDF ou baixar CSV para entregar à empresa. Frequência = presenças ÷ aulas que tiveram chamada no mês: aluno com turma conta as aulas da turma dele e as aulas sem turma; aluno sem turma conta todas as aulas da empresa.
- **Exportação:** CSV do dia / completo.
- **Dados:** alunos (nome, CPF, celular, foto pequena, dados do rosto) e presenças ficam no Postgres, schema `presenca` (tabelas criadas sozinhas ao iniciar).

## Variáveis de ambiente
- `DATABASE_URL`: conexão do Postgres.
- `SENHA_ERICFILIPE`: senha do usuário ericfilipe.
- `SENHA_THIAGOPERSONAL`: senha do usuário thiagopersonal.
- `PORT`: porta (padrão 3000).

## Rodar
```
npm install
npm test   # testes da validação de CPF e celular
DATABASE_URL=postgres://... SENHA_ERICFILIPE=... SENHA_THIAGOPERSONAL=... npm start
```
Abre em http://localhost:3000 (porta pela variável `PORT`). Health check: `/health`.

## Publicar
A câmera exige **https**. O app precisa de **1 GB de RAM**: a leitura do rosto no servidor usa uns 450 MB depois da primeira foto. Funciona como app Node (Shard Cloud, Render, etc. — há `Dockerfile`) (precisa de Postgres).

## Atenção
- Rosto é dado biométrico e CPF é dado pessoal (LGPD): colete autorização dos alunos.
- Leitor facial: regras em `rosto.js` (testadas em `rosto.test.js`). Detector SSD; só marca com o mesmo aluno em 3 quadros seguidos (`QUADROS`), recusa quando dois alunos ficam parecidos demais (`MARGEM`), exige rosto perto, de frente e com luz, e pede prova de vida (piscar ou virar um pouco o rosto) para foto não passar. Leituras bem seguras (`APRENDER`) guardam o rosto do dia: ficam os 5 do cadastro + os 5 mais recentes. `LIMIAR` menor = mais rigoroso.
