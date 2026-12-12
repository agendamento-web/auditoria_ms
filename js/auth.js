/* ============================================================
   LOGIN, CRIAÇÃO DE CONTA, PRIMEIRO ACESSO E TELA DE ESPERA
   Fluxo: criar conta (e-mail/senha) → primeiro acesso (nome, usuário, unidade)
          → "aguardando liberação" → administrador libera → entra.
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
  const a = mostrarAuth(`<form id="f-login"><label>E-mail</label><input type="email" id="a-email" autocomplete="username" required>
    <label>Senha</label><input type="password" id="a-senha" autocomplete="current-password" ${MODO_DEMO ? '' : 'required'}>
    <p class="erro" id="a-erro"></p><button class="btn" type="submit">Entrar</button></form>
    <button class="link" id="a-criar">Primeiro acesso? Criar conta</button>${demo}`);
  $('#f-login', a).onsubmit = async ev => {
    ev.preventDefault();
    try { await DB.entrar($('#a-email').value.trim(), $('#a-senha').value); } catch (e) { $('#a-erro').textContent = traduzirErro(e); }
  };
  $('#a-criar', a).onclick = telaCriarConta;
  a.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => DB.entrar(b.dataset.demo, ''));
  if (MODO_DEMO) $('#a-reset', a).onclick = () => DB.reiniciarDemo();
}

// Passo 1: e-mail e senha
function telaCriarConta() {
  const a = mostrarAuth(`<h2>Criar conta</h2><form id="f-conta"><label>E-mail</label><input type="email" id="c-email" required>
    <label>Senha (mínimo 6 caracteres)</label><input type="password" id="c-senha" minlength="6" autocomplete="new-password" required>
    <label>Repita a senha</label><input type="password" id="c-senha2" autocomplete="new-password" required>
    <p class="erro" id="c-erro"></p><button class="btn" type="submit">Continuar</button></form>
    <button class="link" id="c-voltar">Voltar ao login</button>`);
  $('#c-voltar', a).onclick = telaLogin;
  $('#f-conta', a).onsubmit = async ev => {
    ev.preventDefault();
    if ($('#c-senha').value !== $('#c-senha2').value) { $('#c-erro').textContent = 'As senhas não conferem.'; return; }
    try { await DB.cadastrar($('#c-email').value.trim(), $('#c-senha').value); } catch (e) { $('#c-erro').textContent = traduzirErro(e); }
  };
}

// Passo 2: nome completo, nome de usuário (máx. 10, MAIÚSCULO, único) e unidade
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
    try {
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
