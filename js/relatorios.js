/* ============================================================
   RELATÓRIOS: Excel (.xlsx formatado) e PDF (impressão)
   Gerados no navegador, respeitando os filtros da tela.
   ============================================================ */
const Relatorios = (() => {
  let xlsxCarregado = false;
  function carregarXLSX() {
    if (xlsxCarregado || typeof XLSX !== 'undefined') { xlsxCarregado = true; return Promise.resolve(); }
    return new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = () => { xlsxCarregado = true; ok(); };
      s.onerror = () => falha(new Error('Não foi possível carregar a biblioteca de Excel. Verifique a internet.'));
      document.head.append(s);
    });
  }
  const nomeArquivo = base => base + '-' + diaLocal(agora()) + '.xlsx';
  const cabecalhoPadrao = (titulo, subtitulo) => [
    titulo,
    subtitulo || '',
    'Gerado em ' + dataHora(agora()) + ' por ' + (App.perfil?.nomeCompleto || App.perfil?.nomeUsuario || '')
  ].filter(Boolean);

  // dados = { titulo, subtitulo, arquivo, colunas:[{t, largura, fmt}], linhas:[[..]], totais:[[rotulo, valor]] }
  async function excel(dados) {
    await carregarXLSX();
    const cab = cabecalhoPadrao(dados.titulo, dados.subtitulo);
    const aoa = [
      ...cab.map(l => [l]),
      [],
      dados.colunas.map(c => c.t),
      ...dados.linhas,
      [],
      ...(dados.totais || []).map(t => [t[0], t[1]])
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = dados.colunas.map(c => ({ wch: c.largura || 18 }));
    const linhaCab = cab.length + 2; // 1-based: cabeçalho da tabela
    dados.colunas.forEach((c, i) => {
      if (!c.fmt) return;
      for (let r = linhaCab; r < linhaCab + dados.linhas.length; r++) {
        const cel = ws[XLSX.utils.encode_cell({ r, c: i })];
        if (cel && typeof cel.v === 'number') cel.z = c.fmt;
      }
    });
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: linhaCab - 1, c: 0 }, e: { r: linhaCab - 1 + dados.linhas.length, c: dados.colunas.length - 1 } }) };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, dados.aba || 'Relatório');
    XLSX.writeFile(wb, nomeArquivo(dados.arquivo || 'relatorio'));
  }

  function pdf(dados) {
    const cab = cabecalhoPadrao(dados.titulo, dados.subtitulo);
    const fmtCel = (v, c) => typeof v === 'number' && c.fmt && c.fmt.includes('R$') ? moeda(v) : esc(v ?? '');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(dados.titulo)}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif;color:#14324f;margin:24px}
      h1{color:#145aa3;font-size:20px;margin:0 0 4px}
      .sub{color:#5a7186;font-size:12px;margin:2px 0}
      table{width:100%;border-collapse:collapse;margin-top:14px;font-size:11px}
      th{background:#1e78d6;color:#fff;text-align:left;padding:6px}
      td{border-bottom:1px solid #d7e6f5;padding:5px 6px;vertical-align:top}
      tr:nth-child(even) td{background:#f2f8fd}
      .totais{margin-top:16px;font-size:13px}
      .totais b{color:#145aa3}
      @media print{body{margin:10mm}}
    </style></head><body>
    <h1>📦 ${esc(cab[0])}</h1>
    ${cab.slice(1).map(l => `<p class="sub">${esc(l)}</p>`).join('')}
    <table><thead><tr>${dados.colunas.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead>
    <tbody>${dados.linhas.map(l => `<tr>${l.map((v, i) => `<td>${fmtCel(v, dados.colunas[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${dados.colunas.length}">Nenhum registro.</td></tr>`}</tbody></table>
    ${(dados.totais || []).length ? `<div class="totais">${dados.totais.map(t => `<p>${esc(t[0])}: <b>${typeof t[1] === 'number' ? moeda(t[1]) : esc(t[1])}</b></p>`).join('')}</div>` : ''}
    <script>window.onload=()=>setTimeout(()=>window.print(),300)</` + `script></body></html>`;
    const w = window.open('', '_blank');
    if (!w) { toast('O navegador bloqueou a janela do PDF. Libere pop-ups para este site.', 'erro'); return; }
    w.document.write(html); w.document.close();
  }

  // Monta os botões 📄 PDF / 📊 Excel dentro de um elemento. montar() devolve os dados do relatório.
  function botoes(el, montar) {
    el.innerHTML = `<div style="display:flex;gap:.5rem;flex-wrap:wrap">
      <button class="btn peq sec" data-rel="pdf">📄 Relatório PDF</button>
      <button class="btn peq sec" data-rel="excel">📊 Relatório Excel</button></div>`;
    el.querySelector('[data-rel="pdf"]').onclick = () => { try { pdf(montar()); } catch (e) { toast(e.message, 'erro'); } };
    el.querySelector('[data-rel="excel"]').onclick = async () => { try { await excel(montar()); toast('Excel gerado!'); } catch (e) { toast(e.message, 'erro'); } };
  }

  return { excel, pdf, botoes };
})();

// Colunas/linhas padrão de uma lista de divergências (pendentes ou resolvidas).
function dadosRelatorioDivergencias(titulo, lista, resolvida, subtitulo) {
  const colunas = [
    { t: 'Unidade', largura: 22 }, { t: 'Código', largura: 14 }, { t: 'Descrição', largura: 42 },
    { t: 'Fornecedor', largura: 24 }, { t: 'Grade', largura: 12 }, { t: 'Grandeza', largura: 12 },
    { t: 'Situação', largura: 10 }, { t: 'Qtd', largura: 8 },
    { t: 'Custo unit. (R$)', largura: 15, fmt: '"R$" #,##0.00' },
    { t: 'Valor total (R$)', largura: 16, fmt: '"R$" #,##0.00' },
    { t: 'Observação', largura: 36 }, { t: 'Lançada em', largura: 16 }
  ];
  if (resolvida) colunas.push({ t: 'Resolvida em', largura: 16 }, { t: 'Dias p/ resolver', largura: 14 }, { t: 'Resolução', largura: 36 }, { t: 'Resolvido por', largura: 16 });
  else colunas.push({ t: 'Dias pendente', largura: 14 });
  const linhas = lista.map(d => {
    const l = [d.unidadeNome, d.codigoProduto, d.descricao, d.fornecedor, d.grade, d.mapa, d.situacao,
      Number(d.quantidade) || 0, Number(d.custoCongelado) || 0, valorDiv(d), d.observacao || '', dataHora(d.confirmadoEm || d.criadoEm)];
    if (resolvida) l.push(dataHora(d.resolvidoEm), diasDiv(d), d.observacaoResolucao || '', d.resolvidoPor || '');
    else l.push(diasDiv(d));
    return l;
  });
  const somaSit = sit => lista.filter(d => d.situacao === sit).reduce((s, d) => s + valorDiv(d), 0);
  return {
    titulo, subtitulo, aba: resolvida ? 'Resolvidas' : 'Pendências',
    arquivo: resolvida ? 'divergencias-resolvidas' : 'divergencias-pendentes',
    colunas, linhas,
    totais: [
      ['Total de registros', String(lista.length)],
      ['Total em FALTA', somaSit('FALTA')],
      ['Total em SOBRA', somaSit('SOBRA')],
      ['Total geral (falta + sobra)', somaSit('FALTA') + somaSit('SOBRA')]
    ]
  };
}
