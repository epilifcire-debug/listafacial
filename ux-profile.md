# Perfil visual — Avalie360

Ler antes de qualquer mudança de layout, cor, tipografia ou texto de interface.

## Assunto
- Produto: lista de presença por reconhecimento facial para um personal trainer (mais de 100 alunos).
- Quem usa: só o professor/personal (`ericfilipe` Admin master, `thiagopersonal` Admin). Alunos não têm acesso.
- Vocabulário: aluno, chamada, presença, cadastro, rosto, empresa, turma, aula.

## Identidade
- Nome do app: **Avalie360** (Consultoria & Projetos). Logo do cliente em `img/logo.png` (transparente, tirada da logo em fundo preto); símbolo "A" com o anel laranja em `img/marca.png` e nos ícones do PWA (fundo branco circular).
- Elemento memorável: as cantoneiras de leitura emoldurando a câmera (`.moldura`), em azul-marinho, laranja e azul como o anel do logo; ficam verdes ao reconhecer o aluno.
- Tom: técnico e limpo.

## Cores
| Nome | Hex | Papel |
|---|---|---|
| Fundo | #eef3f8 | 60% |
| Superfície | #ffffff | 30% (painéis, cabeçalho) |
| Texto | #16214e | azul-marinho do "A" do logo |
| Destaque | #3e6dcb | azul do "valie": ações, links (10%) |
| Laranja | #fe3201 | laranja do "360°": só foco, cantoneira e borda do login (não usar em texto pequeno: contraste baixo) |
| Status | #15803d ok · #c62828 erro | presença registrada / erros |

## Modo noturno
- Botão "Pixel Ícone" (`tema.js`, padrão efcsys-skills): no cabeçalho ao lado do Sair; no login e na página de erro, no canto. Sol (pixels azul-marinho, brilho laranja) vira lua (pixels brancos, brilho azul). Padrão é claro; a escolha fica salva no aparelho.
- Cores no escuro: fundo #0c1230, superfície #151d44, texto #e6eaf6, apoio #9ca7c6, borda #2b3668, links #8eacf3; botões continuam #3e6dcb com texto branco.
- Continuam claros no escuro: a folha do relatório (documento entregue à empresa), a área do logo no login e um fundo branco atrás do símbolo "A" (o topo do A é azul-escuro).

## Tipografia
- Títulos: Montserrat 600 (geométrica, combina com o logo).
- Interface: fonte do sistema 400/500.
- Pesos permitidos: 400 / 500 / 600.

## Padrões de página
| Rota | Padrão |
|---|---|
| /login.html | formulário (onda de entrada/saída) |
| / | painel de trabalho: câmera + cadastro + lista do dia |
| /alunos.html | lista em grade (foto + nome), renomear no cartão, excluir com confirmação |
| /empresas.html | formulário + lista, editar na linha |
| /turmas.html | formulário + lista, editar nome na linha |
| /aulas.html | formulário + lista (dias como caixas), encerrar/reativar |
| /relatorio.html | relatório imprimível (tabela), filtros mês + empresa + turma |
| 404 / 500 / offline | `erro.html` |

## Movimento
- Momento orquestrado: a onda do login (`onda.js`), só ao entrar e sair.
- ColorBends: não usar.

## Proibido neste projeto
- Degradês decorativos, glassmorphism, fundos animados nas telas de trabalho.
- Fundo escuro (o texto azul-marinho do logo some).
- Dados fictícios em listas.
