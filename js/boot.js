/* Inicialização: liga o Firebase (ou o modo demonstração), o menu e o service worker. */
document.addEventListener('DOMContentLoaded', async () => {
  if (localStorage.getItem('menu_recolhido') === '1') document.body.classList.add('menu-recolhido');
  $('#btn-menu').onclick = () => {
    if (window.innerWidth <= 860) $('#menu').classList.toggle('aberto');
    else {
      document.body.classList.toggle('menu-recolhido');
      localStorage.setItem('menu_recolhido', document.body.classList.contains('menu-recolhido') ? '1' : '0');
    }
  };
  $('#btn-sair').onclick = sair;
  try {
    await DB.iniciar();
    if (MODO_DEMO) $('#aviso-demo').hidden = false;
    DB.aoMudarAuth(aoMudarAuth);
  } catch (e) {
    mostrarAuth(`<h2>Não foi possível iniciar</h2><p class="erro">${esc(e.message)}</p><p class="mudo">Confira a conexão e a configuração em js/firebase-config.js.</p>`);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
});
