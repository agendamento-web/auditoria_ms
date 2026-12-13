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
  // Celular: tocar fora da barra lateral fecha ela; escolher uma tela também fecha.
  document.addEventListener('click', ev => {
    const menu = $('#menu');
    if (window.innerWidth > 860 || !menu.classList.contains('aberto')) return;
    if (!menu.contains(ev.target) && !$('#btn-menu').contains(ev.target)) menu.classList.remove('aberto');
    else if (ev.target.closest('#menu-links a')) menu.classList.remove('aberto');
  });
  $('#btn-sair').onclick = sair;
  // Botão "Instalar aplicativo": só aparece se ainda não estiver instalado.
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let promptInstalar = null;
  const btnInstalar = $('#btn-instalar');
  if (!instalado) {
    window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); promptInstalar = ev; btnInstalar.hidden = false; });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) btnInstalar.hidden = false; // iOS não tem prompt automático
  }
  window.addEventListener('appinstalled', () => { btnInstalar.hidden = true; promptInstalar = null; });
  btnInstalar.onclick = async () => {
    if (promptInstalar) { promptInstalar.prompt(); const r = await promptInstalar.userChoice; if (r.outcome === 'accepted') btnInstalar.hidden = true; promptInstalar = null; }
    else modal({ titulo: 'Instalar aplicativo', corpo: '<p>No iPhone/iPad: toque no botão <b>Compartilhar</b> do Safari e depois em <b>"Adicionar à Tela de Início"</b>.</p><p>No Android/Chrome: abra o menu <b>⋮</b> do navegador e toque em <b>"Instalar aplicativo"</b> ou <b>"Adicionar à tela inicial"</b>.</p>', acoes: [{ texto: 'Entendi' }] });
  };
  try {
    await DB.iniciar();
    if (MODO_DEMO) $('#aviso-demo').hidden = false;
    DB.aoMudarAuth(aoMudarAuth);
  } catch (e) {
    mostrarAuth(`<h2>Não foi possível iniciar</h2><p class="erro">${esc(e.message)}</p><p class="mudo">Confira a conexão e a configuração em js/firebase-config.js.</p>`);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
});
