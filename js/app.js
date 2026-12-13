/* ============================================================
   NÚCLEO: estado global, utilitários, menu e roteador
   ============================================================ */
const App = { usuario: null, perfil: null, unidades: [], produtos: {}, divergencias: [], config: { baseInventario: 0 }, limpezas: [], aoDivs: null, limpaTela: null, ouvindoHash: false };
const TELAS = {}; // cada arquivo registra suas telas aqui: TELAS.id = function(el){ ...; return funcaoDeLimpeza }

const MENU = [
  { id: 'dashboard', nome: 'Painel', ic: '📊' },
  { id: 'nova', nome: 'Nova divergência', ic: '➕', lancar: true },
  { id: 'pendentes', nome: 'Pendências', ic: '⏳' },
  { id: 'resolvidas', nome: 'Resolvidas', ic: '✅' },
  { id: 'historico', nome: 'Histórico', ic: '📜' },
  { id: 'admin', nome: 'Administração', ic: '⚙️', admin: true },
  { id: 'rastreabilidade', nome: 'Rastreabilidade de preços', ic: '🔎', admin: true }
];
const TELAS_COMUNS = [['dashboard', 'Painel'], ['nova', 'Nova divergência'], ['pendentes', 'Pendências'], ['resolvidas', 'Resolvidas'], ['historico', 'Histórico']];

/* ---------- utilitários ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = n => (Number(n) || 0).toLocaleString('pt-BR');
const agora = () => new Date().toISOString();
const dataHora = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const dataCurta = iso => iso ? new Date(iso).toLocaleDateString('pt-BR') : '—';
const diaLocal = iso => new Date(iso).toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local
const diasEntre = (a, b) => Math.max(0, Math.floor((new Date(b) - new Date(a)) / 864e5));
const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// Identidade do produto = código + grade (cor): o mesmo código em cores diferentes são produtos diferentes.
const idProd = (codigo, grade = '') => (String(codigo).trim() + '__' + String(grade ?? '').trim().toUpperCase()).replace(/\//g, '-');
const noPeriodo = (iso, de, ate) => { if (!iso) return false; const d = diaLocal(iso); return (!de || d >= de) && (!ate || d <= ate); };
const ehAdmin = () => App.perfil?.nivel === 'admin';
const podeLancar = () => ['admin', 'lider'].includes(App.perfil?.nivel);
const rotuloNivel = n => ({ admin: 'Administrador geral', lider: 'Líder', leitor: 'Leitor' }[n] || n);
const padraoTelas = nivel => nivel === 'lider' ? TELAS_COMUNS.map(t => t[0]) : ['dashboard', 'pendentes', 'resolvidas'];
const parseNum = v => {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/R\$|\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s); return isNaN(n) ? 0 : n;
};

function unidadesDoUsuario() {
  const ativas = App.unidades.filter(u => u.ativa !== false);
  return ehAdmin() ? ativas : ativas.filter(u => (App.perfil.unidadesVinculadas || []).includes(u.id));
}

function toast(msg, tipo = 'ok') {
  const t = document.createElement('div'); t.className = 'toast ' + (tipo === 'erro' ? 'erro' : ''); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 4500);
}

// Janela modal. acoes = [{texto, classe, fn}] — se fn devolver false, a janela não fecha.
function modal({ titulo, corpo, acoes = [] }) {
  const m = document.createElement('div'); m.className = 'modal-fundo';
  m.innerHTML = `<div class="modal"><h3>${esc(titulo)}</h3><div>${corpo}</div><div class="modal-acoes"></div></div>`;
  acoes.forEach(a => {
    const b = document.createElement('button'); b.className = 'btn ' + (a.classe || ''); b.textContent = a.texto;
    b.onclick = async () => { if (a.fn && (await a.fn(m)) === false) return; m.remove(); };
    $('.modal-acoes', m).append(b);
  });
  document.body.append(m); return m;
}
const perguntar = (msg, txt = 'Confirmar') => new Promise(res => modal({ titulo: 'Confirmar', corpo: `<p>${esc(msg)}</p>`, acoes: [{ texto: 'Voltar', classe: 'sec', fn: () => res(false) }, { texto: txt, fn: () => res(true) }] }));
const pedirTexto = (titulo, rotulo) => new Promise(res => modal({
  titulo, corpo: `<label>${esc(rotulo)}</label><textarea id="pt-txt" rows="3"></textarea>`,
  acoes: [{ texto: 'Voltar', classe: 'sec', fn: () => res(null) }, { texto: 'Confirmar', fn: () => { const v = $('#pt-txt').value.trim(); if (!v) { toast('Preencha este campo.', 'erro'); return false; } res(v); } }]
}));

// Barra de filtros genérica. campos=[{id,rotulo,tipo:'select'|'text'|'date',opcoes:[[valor,rótulo]],ph}] → devolve função que lê os valores.
function montarFiltros(el, campos, aoMudar) {
  el.innerHTML = campos.map(c => `<div class="filtro"><label>${esc(c.rotulo)}</label>${c.tipo === 'select'
    ? `<select data-f="${c.id}">${c.opcoes.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select>`
    : c.tipo === 'checks'
    ? `<details class="dropdown"><summary data-resumo="${c.id}">Selecionar…</summary><div class="checks" data-checks="${c.id}">${c.opcoes.map(o => `<label class="check"><input type="checkbox" value="${esc(o[0])}" ${c.marcadas && c.marcadas.includes(o[0]) ? 'checked' : ''}> ${esc(o[1])}</label>`).join('') || '<span class="mudo">Nenhuma unidade</span>'}</div></details>`
    : `<input data-f="${c.id}" type="${c.tipo}" placeholder="${esc(c.ph || '')}">`}</div>`).join('');
  const ler = () => {
    const o = Object.fromEntries([...el.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]));
    el.querySelectorAll('[data-checks]').forEach(g => o[g.dataset.checks] = [...g.querySelectorAll('input:checked')].map(i => i.value));
    return o;
  };
  const resumir = () => el.querySelectorAll('[data-checks]').forEach(g => {
    const marcadas = [...g.querySelectorAll('input:checked')];
    const sum = el.querySelector(`[data-resumo="${g.dataset.checks}"]`);
    if (sum) sum.textContent = !marcadas.length ? 'Selecionar…' : marcadas.length === 1 ? marcadas[0].parentElement.textContent.trim() : marcadas.length + ' selecionadas';
  });
  resumir();
  el.addEventListener('input', () => { resumir(); aoMudar(ler()); });
  el.addEventListener('click', ev => { if (!ev.target.closest('.dropdown')) el.querySelectorAll('.dropdown[open]').forEach(d => d.removeAttribute('open')); });
  return ler;
}

// Tabela responsiva (vira cartões no celular). cols=[{t:'Título', v:(linha)=>html}]
function tabela(cols, linhas, vazio = 'Nada por aqui ainda.') {
  if (!linhas.length) return `<p class="vazio">${esc(vazio)}</p>`;
  return `<div class="tabela-wrap"><table><thead><tr>${cols.map(c => `<th>${c.t}</th>`).join('')}</tr></thead><tbody>${linhas.map(r => `<tr${r._cls ? ` class="${r._cls}"` : ''}>${cols.map(c => `<td data-l="${esc(c.t)}">${c.v(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// Registra uma ação no histórico (quem, quando, o quê, antes/depois).
async function registrarHistorico({ acao, entidade, entidadeId = '', detalhes = '', antes = null, depois = null, unidadeId = '' }) {
  await DB.criar('historico', { usuarioId: App.usuario.uid, usuarioNome: App.perfil.nomeUsuario, acao, entidade, entidadeId, detalhes, antes, depois, unidadeId, criadoEm: agora() });
}

// Observa uma coleção respeitando as unidades do usuário (admin vê tudo).
function observarPorUnidades(col, ids, cb) {
  if (ehAdmin()) return DB.observar(col, cb, col === 'divergencias' ? {} : { limite: 500 });
  const mapas = {};
  const subs = ids.map(id => DB.observar(col, l => { mapas[id] = l; cb(Object.values(mapas).flat()); }, { campo: 'unidadeId', valor: id }));
  if (!ids.length) cb([]);
  return () => subs.forEach(u => u());
}

/* ---------- menu e roteador ---------- */
function telaPermitida(id) {
  const m = MENU.find(x => x.id === id); if (!m || !App.perfil) return false;
  if (m.admin) return ehAdmin();
  if (m.lancar && !podeLancar()) return false;
  return ehAdmin() || (App.perfil.telasPermitidas || []).includes(id);
}

function montarMenu() {
  $('#menu-links').innerHTML = MENU.filter(m => telaPermitida(m.id)).map(m => `<a href="#${m.id}" data-id="${m.id}" title="${esc(m.nome)}"><span>${m.ic}</span><span class="menu-nome">${esc(m.nome)}</span></a>`).join('');
}

function navegar() {
  if (!App.perfil || App.perfil.status !== 'liberado') return;
  const id = (location.hash || '').slice(1);
  const alvo = telaPermitida(id) ? id : MENU.find(m => telaPermitida(m.id))?.id;
  const el = $('#conteudo');
  if (!alvo) { el.innerHTML = '<div class="cartao"><h2>Nenhuma tela liberada</h2><p>Peça ao administrador para liberar suas telas.</p></div>'; return; }
  if (location.hash !== '#' + alvo) { location.hash = alvo; return; }
  if (App.limpaTela) { App.limpaTela(); App.limpaTela = null; }
  App.aoDivs = null;
  $('#titulo').textContent = MENU.find(m => m.id === alvo).nome;
  document.querySelectorAll('#menu-links a').forEach(a => a.classList.toggle('ativo', a.dataset.id === alvo));
  $('#menu').classList.remove('aberto');
  el.innerHTML = '';
  const r = TELAS[alvo](el);
  if (typeof r === 'function') App.limpaTela = r;
  window.scrollTo(0, 0);
}

// Entra no sistema (usuário já liberado): carrega unidades, base, config e acompanha as divergências em tempo real.
async function entrarSistema() {
  $('#tela-auth').hidden = true; $('#app').hidden = false;
  $('#usuario-info').textContent = `${App.perfil.nomeUsuario} · ${rotuloNivel(App.perfil.nivel)}`;
  montarMenu();
  App.unidades = (await DB.listar('unidades')).sort((a, b) => a.nome.localeCompare(b.nome));
  const cfg = await DB.obter('config', 'geral'); if (cfg) App.config = cfg;
  await recarregarProdutos();
  App.limpezas.push(observarPorUnidades('divergencias', App.perfil.unidadesVinculadas || [], l => { App.divergencias = l; if (App.aoDivs) App.aoDivs(); }));
  if (!App.ouvindoHash) { window.addEventListener('hashchange', navegar); App.ouvindoHash = true; }
  navegar();
}
async function recarregarProdutos() {
  App.produtos = Object.fromEntries((await DB.listar('produtos')).map(p => [p.id, p]));
}

function limparSessao() {
  if (App.limpaTela) { App.limpaTela(); App.limpaTela = null; }
  App.limpezas.forEach(f => f()); App.limpezas = [];
  Object.assign(App, { perfil: null, unidades: [], produtos: {}, divergencias: [], aoDivs: null });
  history.replaceState(null, '', location.pathname);
}
async function sair() { limparSessao(); await DB.sair(); }
