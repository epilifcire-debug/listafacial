# Lista Facial

Lista de presença por reconhecimento facial. Página web estática: tudo roda no navegador, sem servidor.

- **Cadastro:** nome + 3 capturas do rosto.
- **Chamada:** câmera ligada, reconhece e registra presença (1 vez por dia por aluno).
- **Exportação:** CSV do dia / completo, e backup JSON.

## Publicar
A câmera exige **https**. Publique a pasta em qualquer hospedagem estática (Vercel, Netlify, GitHub Pages).

## Rodar local
```
python3 -m http.server 8000
```
e abra http://localhost:8000

## Atenção
- Dados ficam no navegador do aparelho (localStorage). Faça backup.
- Rosto é dado biométrico (LGPD): colete autorização dos alunos.
- Ajuste `LIMIAR` em `index.html` (menor = mais rigoroso).
