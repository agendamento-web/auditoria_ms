/* ============================================================
   DIVERGÊNCIAS: nova (rascunho), pendências, resolvidas, histórico
   Fluxo: Rascunho → Pendente → Resolvido (ou Cancelado com justificativa)
   Nada é apagado: toda ação grava no histórico.
   ============================================================ */
const valorDiv = d => (Number(d.quantidade) || 0) * (Number(d.custoCongelado) || 0);
const diasDiv = d => d.status === 'pendente' ? diasEntre(d.confirmadoEm, agora()) : d.status === 'resolvido' ? (d.diasParaResolver ?? diasEntre(d.confirmadoEm, d.resolvidoEm)) : 0;
const badgeSit = s => `<span class="badge ${s === 'FALTA' ? 'b-falta' : 'b-sobra'}">${esc(s)}</span>`;
const podeAgirEm = d => podeLancar() && (ehAdmin() || (App.perfil.unidadesVinculadas || []).includes(d.unidadeId));
const mapasDaBase = () => [...new Set(Object.values(App.produtos).map(p => p.mapa).filter(Boolean))].sort();

/* ---------- rastreabilidade de preços ---------- */
function docPreco(prod, campo, antes, depois, origem, ref = '') {
  const v = antes ? ((depois - antes) / antes) * 100 : null;
  return {
    usuarioId: App.usuario.uid, usuarioNome: App.perfil.nomeUsuario, codigoProduto: prod.codigo || prod.codigoProduto, descricao: prod.descricao,
    campo, valorAntes: antes, valorDepois: depois, variacaoPercentual: v === null ? null : Math.round(v * 100) / 100, origemAlteracao: origem, referencia: ref, criadoEm: agora()
  };
}

// Corrige custo/valor de venda NA BASE (vale para todos) e registra na rastreabilidade + histórico.
async function atualizarBasePreco(prod, custo, venda, origem) {
  const ops = [], campos = {};
  if (custo !== prod.custoUnitario) { campos.custoUnitario = custo; ops.push({ col: 'rastreabilidadePrecos', dados: docPreco(prod, 'custoUnitario', prod.custoUnitario, custo, origem) }); }
  if (venda !== prod.valorVenda) { campos.valorVenda = venda; ops.push({ col: 'rastreabilidadePrecos', dados: docPreco(prod, 'valorVenda', prod.valorVenda, venda, origem) }); }
  if (!ops.length) return;
  ops.push({ col: 'produtos', id: idProd(prod.codigo, prod.grade), dados: { ...campos, atualizadoEm: agora(), atualizadoPor: App.perfil.nomeUsuario } });
  await DB.lote(ops);
  await registrarHistorico({ acao: 'Alterou preço na base', entidade: 'produto', entidadeId: idProd(prod.codigo, prod.grade), detalhes: `${prod.codigo} - ${prod.descricao} ${prod.grade || ''} (${origem})`, antes: { custoUnitario: prod.custoUnitario, valorVenda: prod.valorVenda }, depois: { custoUnitario: custo, valorVenda: venda } });
  if (App.produtos[idProd(prod.codigo, prod.grade)]) Object.assign(App.produtos[idProd(prod.codigo, prod.grade)], campos);
}

/* ---------- ações sobre uma divergência ---------- */
const resumoDiv = d => `${d.codigoProduto} - ${d.descricao} (${d.situacao} ${d.quantidade})`;

async function confirmarPendencia(d) {
  if (!(await perguntar('Confirmar esta divergência como PENDENTE? A contagem de dias começa agora.', 'Confirmar pendência'))) return;
  await DB.salvar('divergencias', d.id, { status: 'pendente', confirmadoEm: agora(), confirmadoPor: App.perfil.nomeUsuario });
  await registrarHistorico({ acao: 'Confirmou pendência', entidade: 'divergencia', entidadeId: d.id, detalhes: resumoDiv(d), antes: { status: d.status }, depois: { status: 'pendente' }, unidadeId: d.unidadeId });
  toast('Pendência confirmada.');
}

function resolverDiv(d) {
  modal({
    titulo: 'Resolver divergência',
    corpo: `<p><b>${esc(resumoDiv(d))}</b><br><span class="mudo">${esc(d.unidadeNome)} · pendente há ${diasDiv(d)} dia(s)</span></p>
      <label>Observação da resolução</label><textarea id="r-obs" rows="3" placeholder="Ex.: encontrado no fundo do depósito, misturado com outra grade"></textarea>`,
    acoes: [{ texto: 'Voltar', classe: 'sec' }, {
      texto: 'Marcar como resolvido', classe: 'verde', fn: async () => {
        const obs = $('#r-obs').value.trim(); if (!obs) { toast('Escreva a observação da resolução.', 'erro'); return false; }
        const dias = diasEntre(d.confirmadoEm, agora());
        await DB.salvar('divergencias', d.id, { status: 'resolvido', resolvidoPor: App.perfil.nomeUsuario, resolvidoPorId: App.usuario.uid, resolvidoEm: agora(), observacaoResolucao: obs, diasParaResolver: dias });
        await registrarHistorico({ acao: 'Resolveu divergência', entidade: 'divergencia', entidadeId: d.id, detalhes: `${resumoDiv(d)} — ${dias} dia(s). ${obs}`, antes: { status: 'pendente' }, depois: { status: 'resolvido' }, unidadeId: d.unidadeId });
        toast('Divergência resolvida.');
      }
    }]
  });
}

async function cancelarDiv(d) {
  const just = await pedirTexto('Cancelar divergência', 'Justificativa do cancelamento (obrigatória)'); if (!just) return;
  await DB.salvar('divergencias', d.id, { status: 'cancelado', canceladoPor: App.perfil.nomeUsuario, canceladoEm: agora(), justificativaCancelamento: just });
  await registrarHistorico({ acao: 'Cancelou divergência', entidade: 'divergencia', entidadeId: d.id, detalhes: `${resumoDiv(d)} — ${just}`, antes: { status: d.status }, depois: { status: 'cancelado' }, unidadeId: d.unidadeId });
  toast('Divergência cancelada (o registro continua no histórico).');
}

/* ---------- TELA: nova divergência + meus rascunhos ---------- */
TELAS.nova = function (el) {
  const unis = unidadesDoUsuario();
  let sel = null, inicial = { custo: 0, venda: 0 }, editando = null, sit = 'FALTA';
  const q = s => el.querySelector(s);
  el.innerHTML = `<div class="cartao"><h2 id="f-titulo">Nova divergência</h2><div id="f-edit" class="alerta" hidden></div>
    <label>Origem (central/loja) — obrigatória</label>
    <select id="f-un">${unis.length === 1 ? '' : '<option value="">Selecione a origem…</option>'}${unis.map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')}</select>
    <label>Código do produto (ou parte da descrição)</label>
    <input id="f-cod" autocomplete="off" placeholder="Digite o código…"><div id="f-sug" class="sugestoes"></div><div id="f-info" class="prod-info"></div>
    <div class="grade2 manter"><div><label>Custo unitário (R$)</label><input id="f-custo" type="number" step="0.01" min="0" inputmode="decimal"></div>
    <div><label>Valor de venda (R$)</label><input id="f-venda" type="number" step="0.01" min="0" inputmode="decimal"></div></div>
    <p id="f-aviso" class="mudo" hidden>⚠ Alterar custo/venda atualiza a base de TODAS as unidades e fica registrado na rastreabilidade.</p>
    <label>Situação</label><div class="seg"><button type="button" class="on falta" data-s="FALTA">FALTA</button><button type="button" data-s="SOBRA">SOBRA</button></div>
    <label>Quantidade</label><input id="f-qtd" type="number" min="1" step="1" inputmode="numeric" value="1">
    <label>Observação (inclua o volume, ex.: "faltando volume 2/2")</label><textarea id="f-obs" rows="3"></textarea>
    <div class="btns"><button class="btn sec" id="f-rasc">Salvar rascunho</button><button class="btn" id="f-pend">Salvar e confirmar pendência</button></div>
    <button class="link" id="f-limpar" hidden>Cancelar edição</button></div>
    <div class="cartao"><h2>Meus rascunhos</h2><p class="mudo">Rascunhos não aparecem no painel nem no macro até virarem pendência.</p><div id="rascs"></div></div>`;

  const aviso = () => { q('#f-aviso').hidden = !(sel && (Number(q('#f-custo').value) !== inicial.custo || Number(q('#f-venda').value) !== inicial.venda)); };
  const pintarSit = () => el.querySelectorAll('.seg button').forEach(b => { b.className = b.dataset.s === sit ? 'on ' + sit.toLowerCase() : ''; });
  const escolher = p => {
    sel = p; inicial = { custo: p.custoUnitario, venda: p.valorVenda }; q('#f-cod').value = p.codigo; q('#f-sug').innerHTML = '';
    q('#f-info').innerHTML = `<b>${esc(p.descricao)}</b><br>Fornecedor: ${esc(p.fornecedor)} · Grade: ${esc(p.grade)} · Mapa: ${esc(p.mapa)}`;
    q('#f-custo').value = p.custoUnitario; q('#f-venda').value = p.valorVenda; aviso();
  };
  const limpar = () => {
    sel = null; editando = null; sit = 'FALTA'; pintarSit();
    ['#f-cod', '#f-obs', '#f-custo', '#f-venda'].forEach(s => q(s).value = ''); q('#f-qtd').value = 1;
    q('#f-info').innerHTML = ''; q('#f-sug').innerHTML = ''; q('#f-edit').hidden = true; q('#f-limpar').hidden = true; q('#f-titulo').textContent = 'Nova divergência'; aviso();
    if (unis.length === 1) q('#f-un').value = unis[0].id;
  };
  if (unis.length === 1) q('#f-un').value = unis[0].id; // um só vínculo: já vem selecionado

  q('#f-cod').addEventListener('input', () => {
    const bruto = q('#f-cod').value, t = semAcento(bruto);
    if (sel && semAcento(sel.codigo) !== t) { sel = null; q('#f-info').innerHTML = ''; }
    if (!t) { q('#f-sug').innerHTML = ''; return; }
    // Mesmo código em várias grades (cores): mostra as opções para a pessoa escolher a cor certa.
    const variantes = Object.values(App.produtos).filter(p => semAcento(p.codigo) === t);
    if (variantes.length === 1) { escolher(variantes[0]); return; }
    if (t.length < 2 && !variantes.length) { q('#f-sug').innerHTML = ''; return; }
    const res = variantes.length ? variantes
      : Object.values(App.produtos).filter(p => semAcento(p.codigo).startsWith(t) || semAcento(p.descricao).includes(t)).slice(0, 12);
    q('#f-sug').innerHTML = (variantes.length > 1 ? '<div class="sug vazio">Este código tem mais de uma grade (cor). Escolha a certa:</div>' : '')
      + res.map(p => `<button type="button" class="sug" data-id="${esc(idProd(p.codigo, p.grade))}"><b>${esc(p.codigo)}</b> — ${esc(p.descricao)} <small class="mudo">${esc(p.grade)} · ${moeda(p.custoUnitario)}</small></button>`).join('')
      || '<div class="sug vazio">Nenhum produto encontrado na base</div>';
  });
  q('#f-sug').addEventListener('click', ev => { const b = ev.target.closest('[data-id]'); if (b && App.produtos[b.dataset.id]) escolher(App.produtos[b.dataset.id]); });
  q('#f-custo').addEventListener('input', aviso); q('#f-venda').addEventListener('input', aviso);
  el.querySelectorAll('.seg button').forEach(b => b.onclick = () => { sit = b.dataset.s; pintarSit(); });
  q('#f-limpar').onclick = limpar;

  async function salvar(comoPendente) {
    const un = unis.find(u => u.id === q('#f-un').value), qtd = parseInt(q('#f-qtd').value, 10);
    const custo = Number(q('#f-custo').value), venda = Number(q('#f-venda').value);
    if (!un) return toast('Informe a origem (central/loja). Sem origem não salva.', 'erro');
    if (!sel) return toast('Escolha um produto da base pelo código.', 'erro');
    if (!(qtd > 0)) return toast('Informe a quantidade.', 'erro');
    if (q('#f-custo').value === '' || q('#f-venda').value === '' || custo < 0 || venda < 0) return toast('Informe custo e valor de venda.', 'erro');
    try {
      if (custo !== inicial.custo || venda !== inicial.venda) {
        if (!(await perguntar(`Alterar custo para ${moeda(custo)} e venda para ${moeda(venda)}? Isso atualiza a base de TODAS as unidades.`, 'Atualizar base'))) return;
        const base = App.produtos[idProd(sel.codigo, sel.grade)] || sel;
        await atualizarBasePreco(base, custo, venda, 'lancamento');
      }
      const dados = {
        unidadeId: un.id, unidadeNome: un.nome, codigoProduto: sel.codigo, descricao: sel.descricao, grade: sel.grade, mapa: sel.mapa, fornecedor: sel.fornecedor,
        situacao: sit, quantidade: qtd, observacao: q('#f-obs').value.trim(), custoCongelado: custo, valorVendaCongelado: venda, status: comoPendente ? 'pendente' : 'rascunho'
      };
      const nome = App.perfil.nomeUsuario;
      if (editando) {
        await DB.salvar('divergencias', editando.id, { ...dados, ...(comoPendente ? { confirmadoEm: agora(), confirmadoPor: nome } : {}) });
        await registrarHistorico({ acao: comoPendente ? 'Editou e confirmou pendência' : 'Editou rascunho', entidade: 'divergencia', entidadeId: editando.id, detalhes: resumoDiv(dados), antes: { situacao: editando.situacao, quantidade: editando.quantidade, observacao: editando.observacao, unidadeId: editando.unidadeId }, depois: { situacao: sit, quantidade: qtd, observacao: dados.observacao, unidadeId: un.id }, unidadeId: un.id });
      } else {
        const id = await DB.criar('divergencias', { ...dados, criadoPor: nome, criadoPorId: App.usuario.uid, criadoEm: agora(), confirmadoEm: comoPendente ? agora() : null, confirmadoPor: comoPendente ? nome : null, resolvidoPor: null, resolvidoEm: null, observacaoResolucao: '', diasParaResolver: null });
        await registrarHistorico({ acao: comoPendente ? 'Lançou e confirmou pendência' : 'Lançou rascunho', entidade: 'divergencia', entidadeId: id, detalhes: resumoDiv(dados), depois: { status: dados.status }, unidadeId: un.id });
      }
      toast(comoPendente ? 'Pendência confirmada.' : 'Rascunho salvo.'); limpar();
    } catch (e) { toast(traduzirErro(e), 'erro'); }
  }
  q('#f-rasc').onclick = () => salvar(false);
  q('#f-pend').onclick = () => salvar(true);

  function carregar(d) {
    limpar(); editando = d;
    if (!unis.some(u => u.id === d.unidadeId)) q('#f-un').insertAdjacentHTML('beforeend', `<option value="${esc(d.unidadeId)}">${esc(d.unidadeNome)}</option>`);
    q('#f-un').value = d.unidadeId;
    escolher(App.produtos[idProd(d.codigoProduto, d.grade)] || { codigo: d.codigoProduto, descricao: d.descricao, fornecedor: d.fornecedor, grade: d.grade, mapa: d.mapa, custoUnitario: d.custoCongelado, valorVenda: d.valorVendaCongelado });
    q('#f-custo').value = d.custoCongelado; q('#f-venda').value = d.valorVendaCongelado; inicial = { custo: d.custoCongelado, venda: d.valorVendaCongelado };
    sit = d.situacao; pintarSit(); q('#f-qtd').value = d.quantidade; q('#f-obs').value = d.observacao || '';
    q('#f-titulo').textContent = 'Editar rascunho'; q('#f-edit').hidden = false; q('#f-edit').textContent = 'Editando: ' + resumoDiv(d); q('#f-limpar').hidden = false; aviso();
    window.scrollTo(0, 0);
  }

  const desenharRascunhos = () => {
    const l = App.divergencias.filter(d => d.status === 'rascunho' && d.criadoPorId === App.usuario.uid).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    q('#rascs').innerHTML = tabela([
      { t: 'Unidade', v: d => esc(d.unidadeNome) }, { t: 'Produto', v: d => `<b>${esc(d.codigoProduto)}</b> ${esc(d.descricao)}` },
      { t: 'Situação', v: d => badgeSit(d.situacao) }, { t: 'Qtd', v: d => numero(d.quantidade) }, { t: 'Criado', v: d => dataHora(d.criadoEm) },
      { t: 'Ações', v: d => `<div class="acoes"><button class="btn peq sec" data-a="ed" data-id="${esc(d.id)}">Editar</button><button class="btn peq" data-a="ok" data-id="${esc(d.id)}">Confirmar pendência</button><button class="btn peq verm" data-a="cx" data-id="${esc(d.id)}">Cancelar</button></div>` }
    ], l, 'Você não tem rascunhos.');
  };
  q('#rascs').addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const d = App.divergencias.find(x => x.id === b.dataset.id); if (!d) return;
    if (b.dataset.a === 'ed') carregar(d); else if (b.dataset.a === 'ok') confirmarPendencia(d); else cancelarDiv(d);
  });
  App.aoDivs = desenharRascunhos; desenharRascunhos();
};

/* ---------- TELAS: pendências e resolvidas (mesma estrutura) ---------- */
function telaLista(el, status) {
  const unis = unidadesDoUsuario();
  el.innerHTML = `<div class="cartao"><div class="filtros" id="flt"></div><div id="rel" style="margin-top:.6rem"></div></div><div class="cartao" id="lst"></div>`;
  const ler = montarFiltros($('#flt', el), [
    { id: 'uns', rotulo: 'Unidades (nenhuma marcada = todas)', tipo: 'checks', opcoes: unis.map(u => [u.id, u.nome]) },
    { id: 'sit', rotulo: 'Situação', tipo: 'select', opcoes: [['', 'Todas'], ['FALTA', 'FALTA'], ['SOBRA', 'SOBRA']] },
    { id: 'mapa', rotulo: 'Grandeza (mapa)', tipo: 'select', opcoes: [['', 'Todas'], ...mapasDaBase().map(m => [m, m])] },
    { id: 'busca', rotulo: 'Buscar código/descrição', tipo: 'text', ph: 'Digite para buscar' }
  ], () => desenhar());
  const resolvida = status === 'resolvido';
  let listaAtual = [];
  Relatorios.botoes($('#rel', el), () => {
    const f = ler();
    const partes = [f.uns.length ? unis.filter(u => f.uns.includes(u.id)).map(u => u.nome).join(', ') : 'Todas as unidades'];
    if (f.sit) partes.push(f.sit);
    if (f.mapa) partes.push('Grandeza ' + f.mapa);
    if (f.busca) partes.push('Busca: ' + f.busca);
    return dadosRelatorioDivergencias(resolvida ? 'Relatório de Divergências Resolvidas' : 'Relatório de Pendências de Divergência', listaAtual, resolvida, partes.join(' · '));
  });
  function desenhar() {
    const f = ler(), b = semAcento(f.busca);
    const l = App.divergencias.filter(d => d.status === status && (!f.uns.length || f.uns.includes(d.unidadeId)) && (!f.sit || d.situacao === f.sit) && (!f.mapa || d.mapa === f.mapa)
      && (!b || semAcento(d.codigoProduto).includes(b) || semAcento(d.descricao).includes(b)))
      .sort((x, y) => resolvida ? (y.resolvidoEm || '').localeCompare(x.resolvidoEm || '') : diasDiv(y) - diasDiv(x));
    listaAtual = l;
    const cols = [
      { t: 'Unidade', v: d => esc(d.unidadeNome) },
      { t: 'Produto', v: d => `<b>${esc(d.codigoProduto)}</b> ${esc(d.descricao)}<br><small class="mudo">${esc(d.fornecedor)} · ${esc(d.grade)} · ${esc(d.mapa)}</small>` },
      { t: 'Situação', v: d => badgeSit(d.situacao) }, { t: 'Qtd', v: d => numero(d.quantidade) }, { t: 'Valor (custo)', v: d => moeda(valorDiv(d)) },
      { t: 'Observação', v: d => esc(d.observacao) }
    ];
    if (resolvida) cols.push({ t: 'Resolvida em', v: d => dataHora(d.resolvidoEm) }, { t: 'Dias p/ resolver', v: d => `<span class="dias">${diasDiv(d)}</span>` }, { t: 'Resolução', v: d => `${esc(d.observacaoResolucao)}<br><small class="mudo">por ${esc(d.resolvidoPor)}</small>` });
    else cols.push({ t: 'Dias pendente', v: d => `<span class="dias ${diasDiv(d) >= 15 ? 'velho' : ''}">${diasDiv(d)}</span>` }, {
      t: 'Ações', v: d => podeAgirEm(d) ? `<div class="acoes"><button class="btn peq verde" data-a="rs" data-id="${esc(d.id)}">Resolver</button><button class="btn peq verm" data-a="cx" data-id="${esc(d.id)}">Cancelar</button></div>` : '<span class="mudo">somente leitura</span>'
    });
    $('#lst', el).innerHTML = `<p class="mudo">${l.length} registro(s)</p>` + tabela(cols, l, resolvida ? 'Nenhuma divergência resolvida com esses filtros.' : 'Nenhuma pendência com esses filtros. 🎉');
  }
  $('#lst', el).addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const d = App.divergencias.find(x => x.id === b.dataset.id); if (!d || !podeAgirEm(d)) return;
    if (b.dataset.a === 'rs') resolverDiv(d); else cancelarDiv(d);
  });
  App.aoDivs = desenhar; desenhar();
}
TELAS.pendentes = el => telaLista(el, 'pendente');
TELAS.resolvidas = function (el) {
  const unis = unidadesDoUsuario();
  el.innerHTML = `<div class="cartao"><div class="filtros" id="flt"></div>
    <p class="mudo">A tela abre sem buscar nada. Escolha os filtros e clique em Buscar — só aí o sistema consulta o banco.</p>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">
      <button class="btn" id="btn-buscar">🔍 Buscar</button><span id="rel"></span></div></div>
    <div class="cartao" id="lst"><p class="vazio">Nenhuma busca feita ainda.</p></div>`;
  const ler = montarFiltros($('#flt', el), [
    { id: 'uns', rotulo: 'Unidades (marque uma ou mais)', tipo: 'checks', opcoes: unis.map(u => [u.id, u.nome]) },
    { id: 'sit', rotulo: 'Situação', tipo: 'select', opcoes: [['', 'Todas'], ['FALTA', 'FALTA'], ['SOBRA', 'SOBRA']] },
    { id: 'mapa', rotulo: 'Grandeza (mapa)', tipo: 'select', opcoes: [['', 'Todas'], ...mapasDaBase().map(m => [m, m])] },
    { id: 'de', rotulo: 'Período inicial (resolução)', tipo: 'date' },
    { id: 'ate', rotulo: 'Período final (resolução)', tipo: 'date' },
    { id: 'busca', rotulo: 'Buscar código/descrição', tipo: 'text', ph: 'Digite para buscar' }
  ], () => {});
  let listaAtual = [], buscou = false;
  Relatorios.botoes($('#rel', el), () => {
    if (!buscou) throw new Error('Faça uma busca primeiro, depois gere o relatório.');
    const f = ler();
    const partes = [f.uns.length ? unis.filter(u => f.uns.includes(u.id)).map(u => u.nome).join(', ') : 'Todas as unidades'];
    if (f.de || f.ate) partes.push(`Resolvidas de ${f.de ? dataCurta(f.de + 'T12:00:00') : '…'} até ${f.ate ? dataCurta(f.ate + 'T12:00:00') : '…'}`);
    if (f.sit) partes.push(f.sit);
    if (f.mapa) partes.push('Grandeza ' + f.mapa);
    return dadosRelatorioDivergencias('Relatório de Divergências Resolvidas', listaAtual, true, partes.join(' · '));
  });
  $('#btn-buscar', el).onclick = async () => {
    const f = ler();
    if (!f.uns.length) { toast('Marque pelo menos uma unidade para buscar.', 'erro'); return; }
    if (f.de && f.ate && f.de > f.ate) { toast('O período inicial está depois do período final.', 'erro'); return; }
    const btn = $('#btn-buscar', el); btn.disabled = true; btn.textContent = 'Buscando…';
    try {
      const ids = f.uns;
      let l = await DB.buscarResolvidas(ids, f.de, f.ate);
      const b = semAcento(f.busca);
      l = l.filter(d => (!f.sit || d.situacao === f.sit) && (!f.mapa || d.mapa === f.mapa)
        && (!b || semAcento(d.codigoProduto).includes(b) || semAcento(d.descricao).includes(b)))
        .sort((x, y) => (y.resolvidoEm || '').localeCompare(x.resolvidoEm || ''));
      listaAtual = l; buscou = true;
      $('#lst', el).innerHTML = `<p class="mudo">${l.length} registro(s) encontrado(s)</p>` + tabela([
        { t: 'Unidade', v: d => esc(d.unidadeNome) },
        { t: 'Produto', v: d => `<b>${esc(d.codigoProduto)}</b> ${esc(d.descricao)}<br><small class="mudo">${esc(d.fornecedor)} · ${esc(d.grade)} · ${esc(d.mapa)}</small>` },
        { t: 'Situação', v: d => badgeSit(d.situacao) }, { t: 'Qtd', v: d => numero(d.quantidade) }, { t: 'Valor (custo)', v: d => moeda(valorDiv(d)) },
        { t: 'Observação', v: d => esc(d.observacao) },
        { t: 'Resolvida em', v: d => dataHora(d.resolvidoEm) }, { t: 'Dias p/ resolver', v: d => `<span class="dias">${diasDiv(d)}</span>` },
        { t: 'Resolução', v: d => `${esc(d.observacaoResolucao)}<br><small class="mudo">por ${esc(d.resolvidoPor)}</small>` }
      ], l, 'Nenhuma divergência resolvida com esses filtros.');
    } catch (e) {
      const msg = /index/i.test(e.message || '')
        ? 'O Firebase pediu para criar um índice para esta busca. Abra o link que aparece no erro do console do navegador, clique em criar e tente de novo em alguns minutos.'
        : traduzirErro(e);
      $('#lst', el).innerHTML = `<p class="erro">${esc(msg)}</p>`;
    } finally { btn.disabled = false; btn.textContent = '🔍 Buscar'; }
  };
};

/* ---------- TELA: histórico de ações (busca com período obrigatório) ---------- */
TELAS.historico = function (el) {
  const unis = unidadesDoUsuario();
  el.innerHTML = `<div class="cartao"><div class="filtros" id="flt"></div>
    <p class="mudo">A tela abre sem carregar nada. Informe a data inicial e a final e clique em Buscar — só aí o sistema consulta o banco.</p>
    <button class="btn" id="btn-buscar">🔍 Buscar</button></div>
    <div class="cartao" id="lst"><p class="vazio">Nenhuma busca feita ainda.</p></div>`;
  const ler = montarFiltros($('#flt', el), [
    { id: 'us', rotulo: 'Usuário (nome de usuário)', tipo: 'text', ph: 'Ex.: DOUGLAS' },
    { id: 'uns', rotulo: 'Unidades (nenhuma marcada = todas)', tipo: 'checks', opcoes: unis.map(u => [u.id, u.nome]) },
    { id: 'de', rotulo: 'Data inicial *', tipo: 'date' },
    { id: 'ate', rotulo: 'Data final *', tipo: 'date' }
  ], () => {});
  $('#btn-buscar', el).onclick = async () => {
    const f = ler();
    if (!f.de || !f.ate) { toast('Informe a data inicial e a data final para buscar.', 'erro'); return; }
    if (f.de > f.ate) { toast('A data inicial está depois da data final.', 'erro'); return; }
    const btn = $('#btn-buscar', el); btn.disabled = true; btn.textContent = 'Buscando…';
    try {
      const ids = f.uns.length ? f.uns : (ehAdmin() ? null : unis.map(u => u.id));
      let dados = await DB.buscarHistorico(ids, f.de, f.ate);
      const us = semAcento(f.us);
      const l = dados.filter(h => !us || semAcento(h.usuarioNome).includes(us))
        .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
      const resumo = o => o ? esc(Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(' · ')) : '—';
      $('#lst', el).innerHTML = `<p class="mudo">${l.length} ação(ões) no período — o histórico não pode ser apagado.</p>` + tabela([
        { t: 'Data/hora', v: h => dataHora(h.criadoEm) }, { t: 'Usuário', v: h => esc(h.usuarioNome) }, { t: 'Ação', v: h => `<b>${esc(h.acao)}</b>` },
        { t: 'Detalhes', v: h => esc(h.detalhes) }, { t: 'Antes', v: h => resumo(h.antes) }, { t: 'Depois', v: h => resumo(h.depois) }
      ], l, 'Nenhuma ação registrada nesse período.');
    } catch (e) {
      const msg = /index/i.test(e.message || '')
        ? 'O Firebase pediu para criar um índice para esta busca. Abra o link que aparece no erro do console do navegador, clique em criar e tente de novo em alguns minutos.'
        : traduzirErro(e);
      $('#lst', el).innerHTML = `<p class="erro">${esc(msg)}</p>`;
    } finally { btn.disabled = false; btn.textContent = '🔍 Buscar'; }
  };
};
