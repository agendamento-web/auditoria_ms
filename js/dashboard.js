/* ============================================================
   DASHBOARD: macro em tempo real + gráficos (Chart.js via CDN)
   Macro = divergências PENDENTES (em aberto), valor = quantidade × custo congelado.
   % divergência = (falta + sobra em aberto) ÷ base de inventário (Administração → Parâmetros).
   Acuracidade = 100% − % divergência.
   ============================================================ */
TELAS.dashboard = function (el) {
  const unis = unidadesDoUsuario();
  let graficos = [], paraRastr = null;
  el.innerHTML = `<div id="alerta-preco"></div><div class="cartao"><div class="filtros" id="flt"></div><p class="mudo">O período filtra só as resolvidas — pendência em aberto conta sempre.</p><div id="rel"></div></div><div class="kpis" id="kpis"></div>
    <div class="grade-graficos">
      <div class="cartao"><h3>Pendentes × Resolvidas</h3><canvas id="g1"></canvas></div>
      <div class="cartao"><h3>Falta × Sobra (quantidade e valor)</h3><canvas id="g2"></canvas></div>
      <div class="cartao"><h3>Fornecedores com mais divergência</h3><canvas id="g3"></canvas></div>
      <div class="cartao"><h3>Ranking de centrais/lojas</h3><canvas id="g4"></canvas></div>
    </div><div class="cartao"><h3>Pendências mais antigas</h3><div id="antigas"></div></div>`;
  const ler = montarFiltros($('#flt', el), [
    { id: 'uns', rotulo: 'Unidades (marque uma ou mais; nenhuma = todas)', tipo: 'checks', opcoes: unis.map(u => [u.id, u.nome]) },
    { id: 'de', rotulo: 'Resolvidas de', tipo: 'date' }, { id: 'ate', rotulo: 'Resolvidas até', tipo: 'date' }
  ], () => desenhar());

  Relatorios.botoes($('#rel', el), () => {
    const f = ler();
    const unNome = f.uns.length ? unis.filter(u => f.uns.includes(u.id)).map(u => u.nome).join(', ') : 'Todas as minhas unidades';
    const periodo = (f.de || f.ate) ? ` · Resolvidas de ${f.de ? dataCurta(f.de + 'T12:00:00') : '…'} até ${f.ate ? dataCurta(f.ate + 'T12:00:00') : '…'}` : '';
    const pend = App.divergencias.filter(d => d.status === 'pendente' && (!f.uns.length || f.uns.includes(d.unidadeId)));
    const res = App.divergencias.filter(d => d.status === 'resolvido' && (!f.uns.length || f.uns.includes(d.unidadeId)) && noPeriodo(d.resolvidoEm || d.criadoEm, f.de, f.ate));
    const somaSit = (arr, sit) => arr.filter(d => d.situacao === sit).reduce((s2, d) => s2 + valorDiv(d), 0);
    const base = (f.uns.length ? unis.filter(u => f.uns.includes(u.id)) : unis).reduce((s2, u) => s2 + (Number(u.baseInventario) || 0), 0);
    const pct = base ? ((somaSit(pend, 'FALTA') + somaSit(pend, 'SOBRA')) / base) * 100 : null;
    const fmtPct = p => p === null ? '—' : p.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
    return {
      titulo: 'Relatório do Painel — Macro de Divergências', subtitulo: unNome + periodo,
      arquivo: 'macro-divergencias', aba: 'Macro',
      colunas: [{ t: 'Indicador', largura: 42 }, { t: 'Valor', largura: 24 }],
      linhas: [
        ['Pendências em aberto (registros)', pend.length],
        ['Resolvidas no período (registros)', res.length],
        ['Total em FALTA (aberto)', somaSit(pend, 'FALTA')],
        ['Total em SOBRA (aberto)', somaSit(pend, 'SOBRA')],
        ['Divergência total em aberto (falta + sobra)', somaSit(pend, 'FALTA') + somaSit(pend, 'SOBRA')],
        ['Base de inventário', base || '—'],
        ['% de divergência', fmtPct(pct)],
        ['Acuracidade', fmtPct(pct === null ? null : 100 - pct)]
      ],
      totais: []
    };
  });
  const soma = (arr, sit) => { const a = arr.filter(d => d.situacao === sit); return { qtd: a.reduce((s, d) => s + (Number(d.quantidade) || 0), 0), valor: a.reduce((s, d) => s + valorDiv(d), 0) }; };
  const topo = (arr, chave, n = 6) => { const m = {}; arr.forEach(d => m[d[chave]] = (m[d[chave]] || 0) + 1); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n); };
  const grafico = (id, cfg) => {
    const c = $('#' + id, el);
    if (typeof Chart === 'undefined') { c.replaceWith(Object.assign(document.createElement('p'), { className: 'vazio', textContent: 'Gráfico indisponível (sem acesso à biblioteca Chart.js).' })); return; }
    graficos.push(new Chart(c, cfg));
  };

  function desenhar() {
    graficos.forEach(g => g.destroy()); graficos = [];
    // recria canvases se foram trocados por aviso
    const f = ler();
    // Pendência em aberto conta sempre; o período filtra só as resolvidas (pela data da resolução).
    const todas = App.divergencias.filter(d => (!f.uns.length || f.uns.includes(d.unidadeId)) &&
      (d.status === 'pendente' || (d.status === 'resolvido' && noPeriodo(d.resolvidoEm || d.criadoEm, f.de, f.ate))));
    const pend = todas.filter(d => d.status === 'pendente'), res = todas.filter(d => d.status === 'resolvido');
    const falta = soma(pend, 'FALTA'), sobra = soma(pend, 'SOBRA');
    const unisSel = f.uns.length ? unis.filter(u => f.uns.includes(u.id)) : unis;
    const base = unisSel.reduce((s2, u) => s2 + (Number(u.baseInventario) || 0), 0);
    const pct = base ? ((falta.valor + sobra.valor) / base) * 100 : null;
    const fmtPct = p => p === null ? '—' : p.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
    $('#kpis', el).innerHTML = `
      <div class="kpi"><small>Pendentes</small><b>${numero(pend.length)}</b></div>
      <div class="kpi bom"><small>Resolvidas</small><b>${numero(res.length)}</b></div>
      <div class="kpi falta"><small>Total em FALTA (aberto)</small><b>${moeda(falta.valor)}</b><small>${numero(falta.qtd)} peça(s)</small></div>
      <div class="kpi sobra"><small>Total em SOBRA (aberto)</small><b>${moeda(sobra.valor)}</b><small>${numero(sobra.qtd)} peça(s)</small></div>
      <div class="kpi"><small>% de divergência</small><b>${fmtPct(pct)}</b>${!base ? '<small>defina a base em Administração → Parâmetros</small>' : `<small>base: ${moeda(base)}</small>`}</div>
      <div class="kpi bom"><small>Acuracidade</small><b>${fmtPct(pct === null ? null : 100 - pct)}</b></div>`;

    grafico('g1', { type: 'doughnut', data: { labels: ['Pendentes', 'Resolvidas'], datasets: [{ data: [pend.length, res.length], backgroundColor: ['#e8a317', '#1f9d55'] }] } });
    const fa = soma(todas, 'FALTA'), so = soma(todas, 'SOBRA');
    grafico('g2', {
      type: 'bar', data: { labels: ['FALTA', 'SOBRA'], datasets: [{ label: 'Valor (R$)', data: [fa.valor, so.valor], backgroundColor: '#1e78d6', yAxisID: 'y' }, { label: 'Quantidade', data: [fa.qtd, so.qtd], backgroundColor: '#9cc7f2', yAxisID: 'y1' }] },
      options: { scales: { y: { position: 'left' }, y1: { position: 'right', grid: { drawOnChartArea: false } } } }
    });
    const forn = topo(todas, 'fornecedor');
    grafico('g3', { type: 'bar', data: { labels: forn.map(x => x[0]), datasets: [{ label: 'Divergências', data: forn.map(x => x[1]), backgroundColor: '#1e78d6' }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });
    const un = topo(todas, 'unidadeNome');
    grafico('g4', { type: 'bar', data: { labels: un.map(x => x[0]), datasets: [{ label: 'Divergências', data: un.map(x => x[1]), backgroundColor: '#145aa3' }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });

    $('#antigas', el).innerHTML = tabela([
      { t: 'Dias', v: d => `<span class="dias velho">${diasDiv(d)}</span>` }, { t: 'Unidade', v: d => esc(d.unidadeNome) },
      { t: 'Produto', v: d => `<b>${esc(d.codigoProduto)}</b> ${esc(d.descricao)}` }, { t: 'Situação', v: d => badgeSit(d.situacao) }, { t: 'Valor', v: d => moeda(valorDiv(d)) }
    ], [...pend].sort((a, b) => diasDiv(b) - diasDiv(a)).slice(0, 5), 'Sem pendências em aberto.');
  }
  App.aoDivs = desenhar; desenhar();

  // Aviso para o administrador: alterações de preço hoje
  if (ehAdmin()) {
    paraRastr = DB.observar('rastreabilidadePrecos', l => {
      const hoje = diaLocal(agora()), n = l.filter(r => diaLocal(r.criadoEm) === hoje).length;
      $('#alerta-preco', el).innerHTML = n ? `<div class="alerta">🔔 ${n} alteração(ões) de preço hoje — <a href="#rastreabilidade">ver rastreabilidade</a></div>` : '';
    }, { limite: 300 });
  }
  return () => { graficos.forEach(g => g.destroy()); if (paraRastr) paraRastr(); };
};
