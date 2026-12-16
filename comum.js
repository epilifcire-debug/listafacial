// Funções comuns das telas do app depois do login (cabeçalho, API, campos e confirmação).
const $ = id => document.getElementById(id);

async function api(caminho, opcoes = {}) {
  const r = await fetch('/api/' + caminho, { ...opcoes, headers: { 'Content-Type': 'application/json' } });
  if (r.status === 401) { location.replace('/login.html'); throw new Error('Faça login'); }
  // sem JSON = servidor fora do ar ou reiniciando (ex.: logo depois de publicar uma versão)
  const d = await r.json().catch(() => { throw new Error('Servidor indisponível no momento. Tente de novo em alguns segundos.'); });
  if (!r.ok) throw new Error(d.erro || 'Erro no servidor');
  return d;
}

const dig = v => String(v ?? '').replace(/\D/g, '');
const fmtCpf = v => dig(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
const fmtCel = v => { const d = dig(v).slice(0, 11); return d.length < 3 ? d : `(${d.slice(0, 2)})` + (d.length > 10 ? d.slice(2, 7) + '-' + d.slice(7) : d.slice(2, 6) + (d.length > 6 ? '-' + d.slice(6) : '')); };
const fmtCnpj = v => dig(v).slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Liga um campo à sua regra (função que devolve a mensagem de erro ou ''):
// máscara ao digitar, erro ao sair do campo, erro some ao corrigir.
function campo(inp, err, regra, mascara) {
  const mostrar = msg => { err.textContent = msg; inp.setAttribute('aria-invalid', msg ? 'true' : 'false'); return !msg; };
  inp.addEventListener('input', () => { if (mascara) inp.value = mascara(inp.value); if (err.textContent) mostrar(''); });
  inp.addEventListener('blur', () => { if (inp.value) mostrar(regra(inp.value)); });
  return { validar: () => mostrar(regra(inp.value)), inp, mostrar };
}

// Valida os campos e envia; se o servidor recusar, mostra o erro no campo que alvo(mensagem) indicar.
async function salvarCampos(cs, enviar, alvo = () => cs[0]) {
  const ruins = cs.filter(c => !c.validar());
  if (ruins.length) { ruins[0].inp.focus(); return false; }
  try { await enviar(); return true; }
  catch (e) { const c = alvo(e.message) || cs[0]; c.mostrar(e.message); c.inp.focus(); return false; }
}

function botao(txt, fn, cls = '') { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.className = cls; b.onclick = fn; return b; }

// Janela de confirmação para excluir: nomeia o que será apagado, foco em Cancelar, Esc fecha.
function confirmar(titulo, texto, acao) {
  let d = $('dlgConfirmar');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dlgConfirmar'; d.className = 'confirmar'; d.setAttribute('aria-labelledby', 'dlgTitulo');
    d.innerHTML = '<h2 id="dlgTitulo"></h2><p id="dlgTexto"></p><form method="dialog" class="acoes"><button value="nao" autofocus>Cancelar</button><button value="sim" class="perigo-cheio" id="dlgAcao"></button></form>';
    document.body.append(d);
  }
  $('dlgTitulo').textContent = titulo; $('dlgTexto').textContent = texto; $('dlgAcao').textContent = acao;
  d.returnValue = ''; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'sim'), { once: true }));
}

// Lista com skeleton (só se demorar mais de 150 ms) e erro com "Tentar novamente".
function carregarEm(el, promessa, ok, esqueleto) {
  el.setAttribute('aria-busy', 'true');
  const sk = setTimeout(() => { el.innerHTML = esqueleto; }, 150);
  return promessa().then(ok).catch(e => {
    el.innerHTML = '<div class="vazio"><h3>Não foi possível carregar</h3><p></p><button type="button">Tentar novamente</button></div>';
    el.querySelector('p').textContent = e.message;
    el.querySelector('button').onclick = () => carregarEm(el, promessa, ok, esqueleto);
  }).finally(() => { clearTimeout(sk); el.removeAttribute('aria-busy'); });
}

// Cabeçalho: quem está logado, botão Sair e, no celular, o menu já rolado até a tela atual.
const atual = document.querySelector('.topo nav [aria-current]');
if (atual) atual.parentElement.scrollLeft = atual.offsetLeft - 40;
$('sair').onclick = async () => { await fetch('/api/logout', { method: 'POST' }); ondaIr('/login.html'); };
api('eu').then(u => { $('quem').textContent = `${u.usuario} · ${u.papel}`; }).catch(() => {});

// turmas da empresa escolhida (turma é opcional)
function opcoesTurma(turmas, sel, empresaId, atual, vazio = 'Sem turma') {
  const lista = turmas.filter(t => t.empresa_id === empresaId);
  sel.innerHTML = '';
  sel.append(new Option(!empresaId ? 'Escolha a empresa antes' : lista.length ? vazio : 'Empresa sem turmas', ''));
  lista.forEach(t => sel.append(new Option(t.nome, t.id)));
  sel.value = lista.some(t => t.id === atual) ? atual : '';
  sel.disabled = !lista.length;
}

// período da aula: "07:00 às 07:30" (aula antiga sem fim mostra só o início)
const periodo = a => a.hora_fim ? `${a.hora} às ${a.hora_fim}` : a.hora;
