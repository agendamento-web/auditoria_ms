/* Inicialização: liga o Firebase (ou o modo demonstração), o menu e o service worker. */
document.addEventListener('DOMContentLoaded', async () => {
  $('#btn-menu').onclick = () => $('#menu').classList.toggle('aberto');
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
