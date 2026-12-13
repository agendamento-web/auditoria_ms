/* ============================================================
   LOGIN, PRIMEIRO ACESSO E TELA DE ESPERA
   Fluxo: o administrador cria o acesso (e-mail + senha provisória) no Firebase
          → primeiro login cai no primeiro acesso (nome, usuário, unidade, nova senha)
          → "aguardando liberação" → administrador libera → entra.
   Ninguém cria conta sozinho: não existe tela de cadastro.
   ============================================================ */
function traduzirErro(e) {
  const m = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail não cadastrado.', 'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.', 'auth/invalid-email': 'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente de novo.', 'auth/network-request-failed': 'Sem conexão com a internet.',
    'permission-denied': 'Sem permissão para esta ação (verifique as regras do Firestore).'
  };
  return m[e?.code] || e?.message || 'Erro inesperado.';
}

function mostrarAuth(html) {
  $('#app').hidden = true;
  const a = $('#tela-auth'); a.hidden = false;
  a.innerHTML = `<div class="auth-caixa"><div class="logo">📦</div><h1>Controle de Divergências de Inventário</h1>${html}</div>`;
  return a;
}

// Chamada a cada mudança de login. Decide qual tela mostrar.
async function aoMudarAuth(u) {
  App.usuario = u;
  if (!u) { limparSessao(); return telaLogin(); }
  try {
    App.perfil = await DB.obter('usuarios', u.uid);
    if (!App.perfil) return telaPrimeiroAcesso();
    if (App.perfil.status === 'liberado') return entrarSistema();
    if (App.perfil.status === 'bloqueado') return telaMensagem('Acesso bloqueado', 'Seu acesso foi bloqueado pelo administrador.');
    telaEspera();
  } catch (e) { telaMensagem('Não foi possível entrar', traduzirErro(e)); }
}

function telaMensagem(titulo, texto) {
  const a = mostrarAuth(`<h2>${esc(titulo)}</h2><p>${esc(texto)}</p><button class="btn sec" id="a-sair">Sair</button>`);
  $('#a-sair', a).onclick = sair;
}

function telaLogin() {
  const demo = MODO_DEMO ? `<div class="demo-box"><p>Modo demonstração: entre direto com um perfil de exemplo (sem senha).</p>
    <button class="btn sec" data-demo="frank@demo.com">Administrador (Frank)</button>
    <button class="btn sec" data-demo="lider@demo.com">Líder (2 unidades)</button>
    <button class="btn sec" data-demo="leitor@demo.com">Leitor</button>
    <button class="btn sec" data-demo="novo@demo.com">Aguardando liberação</button>
    <button class="link" id="a-reset">Restaurar dados de exemplo</button></div>` : '';
  const a = mostrarAuth(`<form id="f-login"><label>E-mail ou nome de usuário</label><input type="text" id="a-email" autocomplete="username" required>
    <label>Senha</label><input type="password" id="a-senha" autocomplete="current-password" ${MODO_DEMO ? '' : 'required'}>
    <p class="erro" id="a-erro"></p><button class="btn" type="submit">Entrar</button></form>
    <button class="link" id="a-esqueci">Esqueci minha senha</button>
    <p class="mudo">O acesso é criado pelo administrador. No primeiro login, use o e-mail e a senha provisória que ele te passou.</p>${demo}`);
  $('#f-login', a).onsubmit = async ev => {
    ev.preventDefault();
    try { await DB.entrar($('#a-email').value.trim(), $('#a-senha').value); } catch (e) { $('#a-erro').textContent = traduzirErro(e); }
  };
  $('#a-esqueci', a).onclick = telaEsqueciSenha;
  a.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => DB.entrar(b.dataset.demo, ''));
  if (MODO_DEMO) $('#a-reset', a).onclick = () => DB.reiniciarDemo();
}

// Primeiro acesso: nome completo, nome de usuário (máx. 10, MAIÚSCULO, único) e unidade
async function telaPrimeiroAcesso() {
  let unis = [];
  try { unis = (await DB.listar('unidades')).filter(u => u.ativa !== false).sort((a, b) => a.nome.localeCompare(b.nome)); } catch (e) { }
  const opc = t => unis.filter(u => u.tipo === t).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('');
  const a = mostrarAuth(`<h2>Primeiro acesso</h2><p class="mudo">Conta: ${esc(App.usuario.email)}</p>
    <form id="f-perfil"><label>Nome completo</label><input id="p-nome" required autocomplete="name">
    <label>Nome de usuário (até 10 caracteres, maiúsculo)</label><input id="p-user" maxlength="10" autocapitalize="characters" autocomplete="off" required>
    <p id="p-user-msg" class="mudo">Digite um nome de usuário.</p>
    <label>Unidade onde você trabalha</label><select id="p-un" required><option value="">Selecione…</option>
      <optgroup label="Centrais">${opc('central')}</optgroup><optgroup label="Lojas">${opc('loja')}</optgroup></select>
    <label>Crie sua senha definitiva (mínimo 6 caracteres)</label><input type="password" id="p-senha" minlength="6" autocomplete="new-password" required>
    <label>Repita a nova senha</label><input type="password" id="p-senha2" autocomplete="new-password" required>
    <p class="erro" id="p-erro"></p><button class="btn" id="p-ok" type="submit" disabled>Enviar para liberação</button></form>
    <button class="link" id="p-sair">Sair</button>`);
  let livre = false, seq = 0, timer = null;
  const ok = () => { $('#p-ok').disabled = !(livre && $('#p-nome').value.trim().length > 2 && $('#p-un').value); };
  $('#p-user').oninput = ev => {
    const v = ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 10);
    livre = false; ok(); clearTimeout(timer); const msg = $('#p-user-msg');
    if (!v) { msg.className = 'mudo'; msg.textContent = 'Digite um nome de usuário.'; return; }
    msg.className = 'mudo'; msg.textContent = 'Verificando disponibilidade…';
    const meu = ++seq;
    timer = setTimeout(async () => {
      try { const l = await DB.nomeLivre(v); if (meu !== seq) return; livre = l; msg.className = l ? 'ok' : 'erro'; msg.textContent = l ? `✔ "${v}" está disponível` : `✖ "${v}" já está em uso`; ok(); }
      catch (e) { msg.className = 'erro'; msg.textContent = 'Não foi possível verificar agora.'; }
    }, 350);
  };
  $('#p-nome').oninput = ok; $('#p-un').onchange = ok;
  $('#p-sair', a).onclick = sair;
  $('#f-perfil', a).onsubmit = async ev => {
    ev.preventDefault();
    const un = unis.find(u => u.id === $('#p-un').value);
    if ($('#p-senha').value !== $('#p-senha2').value) { $('#p-erro').textContent = 'As senhas não conferem.'; return; }
    try {
      await DB.trocarSenha($('#p-senha').value);
      await DB.cadastrarPerfil(App.usuario.uid, {
        nomeCompleto: $('#p-nome').value.trim(), nomeUsuario: $('#p-user').value, email: App.usuario.email, nivel: 'leitor',
        unidadesVinculadas: [], unidadeSolicitada: un.id, unidadeSolicitadaNome: un.nome, telasPermitidas: [], status: 'aguardando', criadoEm: agora()
      });
      aoMudarAuth(App.usuario);
    } catch (e) { $('#p-erro').textContent = traduzirErro(e); }
  };
}

// Tela de espera: sem acesso a nenhum dado até o administrador liberar
function telaEspera() {
  const a = mostrarAuth(`<h2>Aguardando liberação do sistema</h2>
    <p>Olá, <b>${esc(App.perfil.nomeCompleto)}</b>! Seu cadastro (usuário <b>${esc(App.perfil.nomeUsuario)}</b>, unidade ${esc(App.perfil.unidadeSolicitadaNome || '—')}) foi enviado ao administrador geral.</p>
    <p class="mudo">Você só entra no sistema depois que ele liberar o acesso.</p>
    <button class="btn" id="e-ver">Verificar novamente</button><button class="btn sec" id="e-sair">Sair</button>`);
  $('#e-ver', a).onclick = () => aoMudarAuth(App.usuario);
  $('#e-sair', a).onclick = sair;
}

// "Esqueci minha senha": informa o e-mail e recebe um link para criar outra senha.
function telaEsqueciSenha() {
  const a = mostrarAuth(`<h2>Esqueci minha senha</h2>
    <p class="mudo">Informe o e-mail do seu acesso. Você vai receber um e-mail com um link para criar uma nova senha.</p>
    <form id="f-rec"><label>E-mail</label><input type="email" id="r-email" autocomplete="email" required>
    <p class="erro" id="r-erro"></p><p class="ok" id="r-ok"></p>
    <button class="btn" type="submit">Enviar e-mail de recuperação</button></form>
    <button class="link" id="r-voltar">Voltar ao login</button>`);
  $('#r-voltar', a).onclick = telaLogin;
  $('#f-rec', a).onsubmit = async ev => {
    ev.preventDefault();
    $('#r-erro').textContent = ''; $('#r-ok').textContent = '';
    try {
      await DB.recuperarSenha($('#r-email').value);
      $('#r-ok').textContent = '✔ E-mail enviado! Abra sua caixa de entrada (e o spam) e clique no link para criar a nova senha.';
    } catch (e) {
      // Não revela se o e-mail existe ou não, por segurança.
      if (e?.code === 'auth/user-not-found') $('#r-ok').textContent = '✔ Se esse e-mail tiver acesso, o link de recuperação foi enviado. Confira a caixa de entrada e o spam.';
      else $('#r-erro').textContent = traduzirErro(e);
    }
  };
}
