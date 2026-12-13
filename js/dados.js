/* ============================================================
   CAMADA DE DADOS
   Uma única interface (DB) com dois "motores":
   - MODO_DEMO: dados em memória/localStorage (sem Firebase)
   - Firebase: Firestore + Auth (SDK "compat" carregado por CDN)
   Não existe função de apagar: ninguém apaga nada no sistema.
   ============================================================ */
const DB = (() => {
  const CHAVE = 'divergencias_demo_v1';
  const FB = '10.12.2';
  let fs = null, auth = null, estado = null, ouvintes = [], cbAuth = null;
  const limpo = o => JSON.parse(JSON.stringify(o)); // remove undefined (Firestore não aceita)
  const novoId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function carregarScript(src) {
    return new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => falha(new Error('Não foi possível carregar ' + src));
      document.head.append(s);
    });
  }

  async function iniciar() {
    if (MODO_DEMO) {
      try { estado = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { estado = null; }
      if (!estado) { estado = gerarDadosDemo(); salvarDemo(); }
      return;
    }
    for (const m of ['app', 'auth', 'firestore']) await carregarScript(`https://www.gstatic.com/firebasejs/${FB}/firebase-${m}-compat.js`);
    firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    fs = firebase.firestore();
    try { await fs.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* sem cache offline neste navegador */ }
  }

  // ---------- DEMO ----------
  function salvarDemo() { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { } }
  function listaDemo(col, f) {
    let l = Object.entries(estado[col] || {}).map(([id, d]) => ({ ...limpo(d), id }));
    if (f && f.campo) l = l.filter(x => x[f.campo] === f.valor);
    if (f && f.limite) l = l.sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || '')).slice(0, f.limite);
    return l;
  }
  function notificar(col) { ouvintes.filter(o => o.col === col).forEach(o => o.cb(listaDemo(col, o.f))); }
  function reiniciarDemo() { localStorage.removeItem(CHAVE); sessionStorage.clear(); location.reload(); }

  // ---------- LEITURA ----------
  // Observa uma coleção em tempo real. f = {campo,valor} (igualdade) ou {limite} (mais recentes). Retorna função para parar.
  function observar(col, cb, f = {}) {
    if (MODO_DEMO) {
      const o = { col, cb, f }; ouvintes.push(o);
      setTimeout(() => cb(listaDemo(col, f)), 0);
      return () => { ouvintes = ouvintes.filter(x => x !== o); };
    }
    let q = fs.collection(col);
    if (f.campo) q = q.where(f.campo, '==', f.valor);
    else if (f.limite) q = q.orderBy('criadoEm', 'desc').limit(f.limite);
    return q.onSnapshot(s => cb(s.docs.map(d => ({ ...d.data(), id: d.id }))), e => console.error('Erro ao ler', col, e));
  }
  async function listar(col) {
    if (MODO_DEMO) return listaDemo(col);
    const s = await fs.collection(col).get();
    return s.docs.map(d => ({ ...d.data(), id: d.id }));
  }
  async function obter(col, id) {
    if (MODO_DEMO) { const d = (estado[col] || {})[id]; return d ? { ...limpo(d), id } : null; }
    const s = await fs.collection(col).doc(id).get();
    return s.exists ? { ...s.data(), id: s.id } : null;
  }

  // ---------- ESCRITA (sempre mescla; nunca apaga) ----------
  async function salvar(col, id, dados) {
    if (MODO_DEMO) { estado[col] = estado[col] || {}; estado[col][id] = { ...(estado[col][id] || {}), ...limpo(dados) }; salvarDemo(); notificar(col); return id; }
    await fs.collection(col).doc(id).set(limpo(dados), { merge: true });
    return id;
  }
  async function criar(col, dados) { return salvar(col, MODO_DEMO ? novoId() : fs.collection(col).doc().id, dados); }

  // Várias gravações de uma vez. ops = [{col, id?, dados}] (sem id → id automático). Blocos de 400.
  async function lote(ops) {
    if (MODO_DEMO) {
      const cols = new Set();
      ops.forEach(o => { estado[o.col] = estado[o.col] || {}; const id = o.id || novoId(); estado[o.col][id] = { ...(estado[o.col][id] || {}), ...limpo(o.dados) }; cols.add(o.col); });
      salvarDemo(); cols.forEach(notificar); return;
    }
    for (let i = 0; i < ops.length; i += 400) {
      const b = fs.batch();
      ops.slice(i, i + 400).forEach(o => b.set(o.id ? fs.collection(o.col).doc(o.id) : fs.collection(o.col).doc(), limpo(o.dados), { merge: true }));
      await b.commit();
    }
  }

  // ---------- NOME DE USUÁRIO ÚNICO ----------
  async function nomeLivre(nome) { return !(await obter('nomesUsuario', nome)); }
  // Cria o perfil e reserva o nome juntos. Se o nome já existir, a regra do Firestore recusa.
  async function cadastrarPerfil(uid, perfil) {
    if (!(await nomeLivre(perfil.nomeUsuario))) throw new Error('Este nome de usuário já está em uso.');
    if (MODO_DEMO) { estado.nomesUsuario[perfil.nomeUsuario] = { uid, email: perfil.email }; estado.usuarios[uid] = limpo(perfil); salvarDemo(); return; }
    const b = fs.batch();
    b.set(fs.collection('nomesUsuario').doc(perfil.nomeUsuario), { uid, email: perfil.email });
    b.set(fs.collection('usuarios').doc(uid), limpo(perfil));
    await b.commit();
  }

  // Busca resolvidas NO BANCO, só quando a pessoa clica em Buscar (economiza leitura).
  // unidadesIds: lista de unidades a consultar (null = todas, só admin). de/ate: 'AAAA-MM-DD' ou ''.
  async function buscarResolvidas(unidadesIds, de, ate) {
    const deISO = de ? new Date(de + 'T00:00:00').toISOString() : '';
    const ateISO = ate ? new Date(ate + 'T23:59:59.999').toISOString() : '';
    if (MODO_DEMO) {
      return listaDemo('divergencias').filter(d => d.status === 'resolvido'
        && (!unidadesIds || unidadesIds.includes(d.unidadeId))
        && (!deISO || (d.resolvidoEm || '') >= deISO) && (!ateISO || (d.resolvidoEm || '') <= ateISO));
    }
    const consultas = (unidadesIds && unidadesIds.length ? unidadesIds : [null]).map(async un => {
      let q = fs.collection('divergencias').where('status', '==', 'resolvido');
      if (un) q = q.where('unidadeId', '==', un);
      if (deISO) q = q.where('resolvidoEm', '>=', deISO);
      if (ateISO) q = q.where('resolvidoEm', '<=', ateISO);
      const snap = await q.get();
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    });
    const listas = await Promise.all(consultas);
    const mapa = {}; listas.flat().forEach(d => mapa[d.id] = d);
    return Object.values(mapa);
  }

  // Busca histórico NO BANCO só no clique em Buscar, sempre com período obrigatório.
  async function buscarHistorico(unidadesIds, de, ate) {
    const deISO = new Date(de + 'T00:00:00').toISOString();
    const ateISO = new Date(ate + 'T23:59:59.999').toISOString();
    if (MODO_DEMO) {
      return listaDemo('historico').filter(h => (!unidadesIds || unidadesIds.includes(h.unidadeId))
        && h.criadoEm >= deISO && h.criadoEm <= ateISO);
    }
    const consultas = (unidadesIds && unidadesIds.length ? unidadesIds : [null]).map(async un => {
      let q = fs.collection('historico').where('criadoEm', '>=', deISO).where('criadoEm', '<=', ateISO);
      if (un) q = q.where('unidadeId', '==', un);
      const snap = await q.get();
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    });
    const listas = await Promise.all(consultas);
    const mapa = {}; listas.flat().forEach(d => mapa[d.id] = d);
    return Object.values(mapa);
  }

  // ---------- AUTENTICAÇÃO ----------
  function aoMudarAuth(cb) {
    cbAuth = cb;
    if (MODO_DEMO) { const uid = sessionStorage.getItem('demo_uid'); cb(uid && estado.contas[uid] ? { uid, email: estado.contas[uid] } : null); return; }
    auth.onAuthStateChanged(u => cb(u ? { uid: u.uid, email: u.email } : null));
  }
  // Aceita e-mail OU nome de usuário. Se for usuário, descobre o e-mail dele antes de entrar.
  async function entrar(emailOuUsuario, senha) {
    let email = emailOuUsuario.trim();
    if (!email.includes('@')) {
      const nome = email.toUpperCase();
      if (MODO_DEMO) {
        const perfil = Object.values(estado.usuarios || {}).find(u => u.nomeUsuario === nome);
        if (!perfil) throw { code: 'auth/user-not-found' };
        email = perfil.email;
      } else {
        const reserva = await obter('nomesUsuario', nome);
        if (!reserva || !reserva.email) throw { code: 'auth/user-not-found' };
        email = reserva.email;
      }
    }
    if (MODO_DEMO) {
      const uid = Object.keys(estado.contas).find(k => estado.contas[k].toLowerCase() === email.toLowerCase());
      if (!uid) throw { code: 'auth/user-not-found' };
      sessionStorage.setItem('demo_uid', uid); cbAuth({ uid, email: estado.contas[uid] }); return;
    }
    await auth.signInWithEmailAndPassword(email, senha);
  }
  // "Esqueci minha senha": o Firebase manda um e-mail com link para a pessoa criar outra senha.
  async function recuperarSenha(email) {
    if (MODO_DEMO) throw new Error('No modo demonstração não há envio de e-mail.');
    await auth.sendPasswordResetEmail(email.trim());
  }
  // Troca a senha provisória (criada pelo administrador) pela definitiva, no primeiro acesso.
  async function trocarSenha(novaSenha) {
    if (MODO_DEMO) return;
    await auth.currentUser.updatePassword(novaSenha);
  }
  async function sair() {
    if (MODO_DEMO) { sessionStorage.removeItem('demo_uid'); cbAuth(null); return; }
    await auth.signOut();
  }

  return { iniciar, observar, listar, obter, salvar, criar, lote, nomeLivre, cadastrarPerfil, buscarResolvidas, buscarHistorico, aoMudarAuth, entrar, recuperarSenha, trocarSenha, sair, reiniciarDemo };
})();
