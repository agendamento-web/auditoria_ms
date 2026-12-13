/* Dados fictícios do MODO DEMONSTRAÇÃO (usados só sem Firebase). */
function gerarDadosDemo() {
  const h = (dias, horas = 0) => new Date(Date.now() - dias * 864e5 - horas * 36e5).toISOString();
  const TODAS = ['dashboard', 'nova', 'pendentes', 'resolvidas', 'historico'];

  const unidades = {
    'central-cd104': { nome: 'CD 104 - Central Vitória', tipo: 'central', codigo: 'CD104', ativa: true },
    'central-cd201': { nome: 'CD 201 - Central Serra', tipo: 'central', codigo: 'CD201', ativa: true },
    'loja-l012': { nome: 'Loja 012 - Shopping Vitória', tipo: 'loja', codigo: 'L012', ativa: true },
    'loja-l015': { nome: 'Loja 015 - Vila Velha', tipo: 'loja', codigo: 'L015', ativa: true },
    'loja-l020': { nome: 'Loja 020 - Linhares', tipo: 'loja', codigo: 'L020', ativa: true }
  };

  const usuarios = {
    u_frank: { nomeCompleto: 'Franklin Souza', nomeUsuario: 'FRANK', email: 'frank@demo.com', nivel: 'admin', unidadesVinculadas: [], telasPermitidas: TODAS, status: 'liberado', criadoEm: h(90) },
    u_douglas: { nomeCompleto: 'Douglas (Admin)', nomeUsuario: 'DOUGLAS', email: 'douglas@demo.com', nivel: 'admin', unidadesVinculadas: [], telasPermitidas: TODAS, status: 'liberado', criadoEm: h(90) },
    u_lider: { nomeCompleto: 'Carlos Lima', nomeUsuario: 'CARLOS', email: 'lider@demo.com', nivel: 'lider', unidadesVinculadas: ['central-cd104', 'loja-l012'], telasPermitidas: TODAS, status: 'liberado', criadoEm: h(60) },
    u_leitor: { nomeCompleto: 'Marina Souza', nomeUsuario: 'MARINA', email: 'leitor@demo.com', nivel: 'leitor', unidadesVinculadas: ['central-cd104'], telasPermitidas: ['dashboard', 'pendentes', 'resolvidas'], status: 'liberado', criadoEm: h(40) },
    u_novo: { nomeCompleto: 'Pedro Alves', nomeUsuario: 'PEDRO', email: 'novo@demo.com', nivel: 'leitor', unidadesVinculadas: [], unidadeSolicitada: 'loja-l015', unidadeSolicitadaNome: 'Loja 015 - Vila Velha', telasPermitidas: [], status: 'aguardando', criadoEm: h(1) }
  };
  const contas = { u_frank: 'frank@demo.com', u_douglas: 'douglas@demo.com', u_lider: 'lider@demo.com', u_leitor: 'leitor@demo.com', u_novo: 'novo@demo.com' };
  const nomesUsuario = {};
  Object.entries(usuarios).forEach(([uid, u]) => nomesUsuario[u.nomeUsuario] = { uid });

  // [código, fornecedor, descrição, grade, mapa/grandeza, custo, venda]
  const P = [
    ['10001', 'Móveis Athenas', 'Roupeiro Athenas 6 Portas', 'BRANCO', 'GRANDE', 1900, 2790],
    ['10002', 'Móveis Athenas', 'Roupeiro Athenas 4 Portas', 'AMENDOA', 'GRANDE', 1350, 1990],
    ['10003', 'Móveis Bianca', 'Roupeiro Bianca 3 Portas', 'BRANCO', 'MEDIO', 820, 1290],
    ['10004', 'Móveis Bianca', 'Roupeiro Bianca 2 Portas', 'CINZA', 'MEDIO', 560, 899],
    ['10005', 'Madesa', 'Cômoda Madesa 4 Gavetas', 'BRANCO', 'MEDIO', 390, 649],
    ['10006', 'Madesa', 'Sapateira Madesa Slim', 'PRETO', 'PEQUENO', 180, 319],
    ['10007', 'Linea Brasil', 'Guarda-roupa Linea Casal', 'FREIJO', 'GRANDE', 1480, 2190],
    ['10008', 'Linea Brasil', 'Criado-mudo Linea', 'FREIJO', 'PEQUENO', 130, 229],
    ['10009', 'Politorno', 'Painel TV Politorno 60"', 'OFF WHITE', 'MEDIO', 310, 549],
    ['10010', 'Politorno', 'Rack Politorno Slim', 'PRETO', 'MEDIO', 270, 479],
    ['10011', 'Móveis Athenas', 'Armário Multiuso Athenas', 'BRANCO', 'PEQUENO', 240, 429],
    ['10012', 'Madesa', 'Mesa Escritório Madesa', 'CARVALHO', 'MEDIO', 350, 599]
  ];
  const produtos = {};
  P.forEach(p => produtos[p[0] + '__' + String(p[3]).toUpperCase()] = { codigo: p[0], fornecedor: p[1], descricao: p[2], grade: p[3], mapa: p[4], custoUnitario: p[5], valorVenda: p[6], atualizadoEm: h(30), atualizadoPor: 'FRANK' });

  // [unidade, índice produto, situação, qtd, observação, status, dias atrás, dias p/ resolver]
  const D = [
    ['central-cd104', 0, 'FALTA', 1, 'Faltando volume 2/2', 'pendente', 21],
    ['central-cd104', 1, 'FALTA', 2, 'Faltando volume 1/2', 'pendente', 14],
    ['central-cd104', 4, 'SOBRA', 3, 'Sobra sem identificação na grandeza MEDIO', 'pendente', 9],
    ['loja-l012', 2, 'FALTA', 1, 'Não localizado na vitrine', 'pendente', 6],
    ['loja-l012', 6, 'FALTA', 1, 'Faltando volume 3/3', 'pendente', 4],
    ['central-cd201', 3, 'SOBRA', 2, 'Possível troca de grade', 'pendente', 3],
    ['loja-l015', 7, 'FALTA', 4, 'Divergência de contagem', 'pendente', 2],
    ['loja-l020', 8, 'SOBRA', 1, 'Painel sem etiqueta', 'pendente', 1],
    ['central-cd104', 5, 'FALTA', 2, 'Encontrado no fundo do depósito, misturado com outra grade', 'resolvido', 25, 5],
    ['loja-l012', 9, 'SOBRA', 1, 'Lançado em outra loja por engano', 'resolvido', 18, 3],
    ['central-cd201', 10, 'FALTA', 1, 'Achado no corredor B', 'resolvido', 12, 2],
    ['central-cd104', 11, 'FALTA', 1, 'Volume localizado na doca', 'resolvido', 30, 9],
    ['central-cd104', 2, 'FALTA', 1, 'Conferir contagem', 'rascunho', 0],
    ['loja-l012', 3, 'SOBRA', 2, '', 'rascunho', 0],
    ['loja-l012', 5, 'FALTA', 1, 'Lançamento duplicado', 'cancelado', 7]
  ];
  const divergencias = {};
  D.forEach((d, i) => {
    const p = P[d[1]], un = unidades[d[0]], dias = d[6];
    const div = {
      unidadeId: d[0], unidadeNome: un.nome, codigoProduto: p[0], descricao: p[2], grade: p[3], mapa: p[4], fornecedor: p[1],
      situacao: d[2], quantidade: d[3], observacao: d[4], custoCongelado: p[5], valorVendaCongelado: p[6], status: d[5],
      criadoPor: 'CARLOS', criadoPorId: 'u_lider', criadoEm: h(dias, 1), confirmadoEm: null, confirmadoPor: null,
      resolvidoPor: null, resolvidoEm: null, observacaoResolucao: '', diasParaResolver: null
    };
    if (d[5] !== 'rascunho' && d[5] !== 'cancelado') { div.confirmadoEm = h(dias); div.confirmadoPor = 'CARLOS'; }
    if (d[5] === 'resolvido') { div.resolvidoPor = 'CARLOS'; div.resolvidoEm = h(dias - d[7]); div.observacaoResolucao = d[4]; div.diasParaResolver = d[7]; }
    if (d[5] === 'cancelado') { div.canceladoPor = 'CARLOS'; div.canceladoEm = h(6); div.justificativaCancelamento = 'Lançado em duplicidade'; }
    divergencias['demo' + (i + 1)] = div;
  });

  const historico = {
    h1: { usuarioId: 'u_lider', usuarioNome: 'CARLOS', acao: 'Confirmou pendência', entidade: 'divergencia', entidadeId: 'demo1', detalhes: '10001 - Roupeiro Athenas 6 Portas (FALTA 1)', antes: { status: 'rascunho' }, depois: { status: 'pendente' }, unidadeId: 'central-cd104', criadoEm: h(21) },
    h2: { usuarioId: 'u_lider', usuarioNome: 'CARLOS', acao: 'Resolveu divergência', entidade: 'divergencia', entidadeId: 'demo9', detalhes: '10006 - Sapateira Madesa Slim (5 dias)', antes: { status: 'pendente' }, depois: { status: 'resolvido' }, unidadeId: 'central-cd104', criadoEm: h(20) },
    h3: { usuarioId: 'u_frank', usuarioNome: 'FRANK', acao: 'Importou base de produtos', entidade: 'produtos', entidadeId: '', detalhes: '12 novos, 0 atualizados', antes: null, depois: null, unidadeId: '', criadoEm: h(30) },
    h4: { usuarioId: 'u_frank', usuarioNome: 'FRANK', acao: 'Liberou usuário', entidade: 'usuario', entidadeId: 'u_leitor', detalhes: 'MARINA liberada como leitor', antes: { status: 'aguardando' }, depois: { status: 'liberado' }, unidadeId: '', criadoEm: h(40) }
  };

  const rastreabilidadePrecos = {
    r1: { usuarioId: 'u_frank', usuarioNome: 'FRANK', codigoProduto: '10003', descricao: 'Roupeiro Bianca 3 Portas', campo: 'custoUnitario', valorAntes: 780, valorDepois: 820, variacaoPercentual: 5.13, origemAlteracao: 'importacao', referencia: '', criadoEm: h(10) },
    r2: { usuarioId: 'u_lider', usuarioNome: 'CARLOS', codigoProduto: '10007', descricao: 'Guarda-roupa Linea Casal', campo: 'valorVenda', valorAntes: 1990, valorDepois: 2190, variacaoPercentual: 10.05, origemAlteracao: 'lancamento', referencia: '', criadoEm: h(3) },
    r3: { usuarioId: 'u_lider', usuarioNome: 'CARLOS', codigoProduto: '10001', descricao: 'Roupeiro Athenas 6 Portas', campo: 'custoUnitario', valorAntes: 1900, valorDepois: 190, variacaoPercentual: -90, origemAlteracao: 'lancamento', referencia: '', criadoEm: h(0, 1) }
  };

  return { usuarios, unidades, produtos, divergencias, historico, rastreabilidadePrecos, nomesUsuario, contas, config: { geral: { baseInventario: 500000 } } };
}
