// Registra o service worker e avisa quando há versão nova (nunca atualiza sozinho no meio da chamada).
if ('serviceWorker' in navigator) {
  const versao = sw => new Promise(ok => {
    if (!sw) return ok('?');
    const c = new MessageChannel(); c.port1.onmessage = e => ok(e.data);
    sw.postMessage('versao', [c.port2]); setTimeout(() => ok('?'), 1000);
  });
  let pediu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pediu) { pediu = false; location.reload(); } });

  async function avisar(reg) {
    if (!reg.waiting || !navigator.serviceWorker.controller || document.getElementById('avisoVersao')) return;
    const [de, para] = await Promise.all([versao(navigator.serviceWorker.controller), versao(reg.waiting)]);
    const div = document.createElement('div');
    div.id = 'avisoVersao'; div.setAttribute('role', 'status');
    div.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;max-width:440px;margin:0 auto;z-index:2000;background:#fff;color:#0e2142;border:1px solid #d5dee8;border-radius:12px;padding:16px;box-shadow:0 12px 32px -16px rgb(14 33 66/.35);font:15px/1.4 system-ui,sans-serif';
    div.innerHTML = '<strong style="display:block;margin-bottom:4px">Nova versão disponível</strong><span></span>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap">'
      + '<button type="button" style="min-height:44px;padding:0 16px;border-radius:8px;border:1px solid #d5dee8;background:#fff;color:#0e2142;font:inherit;cursor:pointer">Depois</button>'
      + '<button type="button" style="min-height:44px;padding:0 16px;border-radius:8px;border:1px solid #1576ad;background:#1576ad;color:#fff;font:inherit;font-weight:500;cursor:pointer">Atualizar agora</button></div>';
    div.querySelector('span').textContent = `v${de} → v${para}`;
    const [depois, agora] = div.querySelectorAll('button');
    depois.onclick = () => div.remove();
    agora.onclick = () => { agora.disabled = true; agora.textContent = 'Atualizando…'; pediu = true; reg.waiting.postMessage('atualizar'); };
    document.body.append(div);
  }

  navigator.serviceWorker.register('/sw.js').then(reg => {
    avisar(reg);
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo.addEventListener('statechange', () => { if (novo.state === 'installed') avisar(reg); });
    });
  }).catch(() => {}); // sem service worker o app continua funcionando como site
}
