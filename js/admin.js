/* ============================================================
   ADMINISTRAÇÃO (só administrador geral) + RASTREABILIDADE DE PREÇOS
   Abas: Usuários · Unidades · Base de produtos · Recalcular valores · Parâmetros
   ============================================================ */
const slug = s => semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const badgeStatus = s => `<span class="badge ${s === 'liberado' ? 'b-ok' : s === 'aguardando' ? 'b-aviso' : 'b-cinza'}">${esc(s)}</span>`;
const CAMPOS_PROD = ['fornecedor', 'descricao', 'grade', 'mapa', 'custoUnitario', 'valorVenda'];
const COLUNAS_IMPORT = {
  codigo: ['codigo', 'cod', 'codigo do produto', 'sku'], fornecedor: ['fornecedor'], descricao: ['descricao', 'descricao do produto', 'produto'], grade: ['grade'],
  mapa: ['mapa', 'grandeza', 'mapa/grandeza', 'mapa grandeza'], custoUnitario: ['custo unitario', 'custo unit', 'custo', 'custo un'],
  valorVenda: ['valor de venda', 'valor venda', 'venda', 'preco de venda', 'preco']
};

TELAS.admin = function (el) {
  let aba = 'usuarios', usuarios = [], pararUsuarios = null;
  const abas = [['usuarios', 'Usuários'], ['unidades', 'Unidades'], ['base', 'Base de produtos'], ['importar-div', 'Importar divergências'], ['recalculo', 'Recalcular valores'], ['config', 'Parâmetros']];
  el.innerHTML = `<div class="abas" id="abas">${abas.map(a => `<button data-a="${a[0]}">${a[1]}</button>`).join('')}</div><div id="aba"></div>`;
  $('#abas', el).onclick = ev => { const b = ev.target.closest('[data-a]'); if (b) { aba = b.dataset.a; mostrar(); } };
  pararUsuarios = DB.observar('usuarios', l => { usuarios = l; if (aba === 'usuarios') abaUsuarios(); });
  function mostrar() {
    el.querySelectorAll('#abas button').forEach(b => b.classList.toggle('ativo', b.dataset.a === aba));
    ({ usuarios: abaUsuarios, unidades: abaUnidades, base: abaBase, 'importar-div': abaImportarDiv, recalculo: abaRecalculo, config: abaConfig })[aba]();
  }
  const area = () => $('#aba', el);

  /* ----- Usuários e liberação de cadastros ----- */
  function abaUsuarios() {
    const ord = [...usuarios].sort((a, b) => (a.status === 'aguardando' ? 0 : 1) - (b.status === 'aguardando' ? 0 : 1) || a.nomeUsuario.localeCompare(b.nomeUsuario));
    const pend = usuarios.filter(u => u.status === 'aguardando').length;
    area().innerHTML = `<div class="cartao"><h2>Usuários e liberação de cadastros</h2>${pend ? `<div class="alerta">⏳ ${pend} cadastro(s) aguardando liberação</div>` : ''}${tabela([
      { t: 'Usuário', v: u => `<b>${esc(u.nomeUsuario)}</b><br><small class="mudo">${esc(u.nomeCompleto)}</small>` }, { t: 'E-mail', v: u => esc(u.email) },
      { t: 'Unidade(s)', v: u => esc(((u.unidadesVinculadas || []).length ? u.unidadesVinculadas : (u.unidadeSolicitada ? [u.unidadeSolicitada] : [])).map(id => App.unidades.find(x => x.id === id)?.nome || id).join(', ') || '—') + (u.status === 'aguardando' ? ' <small class="mudo">(solicitada)</small>' : '') },
      { t: 'Nível', v: u => esc(rotuloNivel(u.nivel)) }, { t: 'Status', v: u => badgeStatus(u.status) },
      { t: 'Ações', v: u => `<button class="btn peq ${u.status === 'aguardando' ? '' : 'sec'}" data-u="${esc(u.id)}">${u.status === 'aguardando' ? 'Revisar e liberar' : 'Editar acesso'}</button>` }
    ], ord, 'Nenhum usuário cadastrado.')}</div>`;
    area().querySelectorAll('[data-u]').forEach(b => b.onclick = () => modalUsuario(usuarios.find(u => u.id === b.dataset.u)));
  }
  function modalUsuario(u) {
    const vinc = (u.unidadesVinculadas || []).length ? u.unidadesVinculadas : (u.unidadeSolicitada ? [u.unidadeSolicitada] : []);
    const telas = (u.telasPermitidas || []).length ? u.telasPermitidas : padraoTelas(u.nivel === 'admin' ? 'lider' : u.nivel);
    const corpo = `<p class="mudo">${esc(u.nomeCompleto)} · ${esc(u.email)}</p>
      <label>Nível de acesso</label><select id="m-nivel"><option value="leitor">Leitor (só leitura)</option><option value="lider">Líder de central/loja</option><option value="admin">Administrador geral</option></select>
      <label>Status</label><select id="m-status"><option value="aguardando">Aguardando</option><option value="liberado">Liberado</option><option value="bloqueado">Bloqueado</option></select>
      <label>Unidades vinculadas</label>${App.unidades.map(x => `<div class="check"><input type="checkbox" class="m-un" id="un-${esc(x.id)}" value="${esc(x.id)}" ${vinc.includes(x.id) ? 'checked' : ''}><label for="un-${esc(x.id)}">${esc(x.nome)} <small class="mudo">(${x.tipo})</small></label></div>`).join('')}
      <label>Telas que pode acessar</label>${TELAS_COMUNS.map(t => `<div class="check"><input type="checkbox" class="m-tela" id="t-${t[0]}" value="${t[0]}" ${telas.includes(t[0]) ? 'checked' : ''}><label for="t-${t[0]}">${t[1]}</label></div>`).join('')}`;
    const m = modal({
      titulo: `Acesso de ${u.nomeUsuario}`, corpo, acoes: [{ texto: 'Cancelar', classe: 'sec' }, {
        texto: 'Salvar', fn: async mm => {
          const nivel = $('#m-nivel', mm).value, status = $('#m-status', mm).value;
          const un = [...mm.querySelectorAll('.m-un:checked')].map(c => c.value), tl = [...mm.querySelectorAll('.m-tela:checked')].map(c => c.value);
          if (status === 'liberado' && nivel !== 'admin' && !un.length) { toast('Vincule pelo menos uma unidade.', 'erro'); return false; }
          if (u.id === App.usuario.uid && (nivel !== 'admin' || status !== 'liberado')) { toast('Você não pode remover o seu próprio acesso de administrador.', 'erro'); return false; }
          const novo = { nivel, status, unidadesVinculadas: nivel === 'admin' ? [] : un, telasPermitidas: tl };
          await DB.salvar('usuarios', u.id, novo);
          await registrarHistorico({ acao: status === 'liberado' && u.status !== 'liberado' ? 'Liberou usuário' : 'Alterou acesso de usuário', entidade: 'usuario', entidadeId: u.id, detalhes: `${u.nomeUsuario}: ${rotuloNivel(nivel)}, ${status}`, antes: { nivel: u.nivel, status: u.status, unidades: (u.unidadesVinculadas || []).join(',') }, depois: { nivel, status, unidades: un.join(',') } });
          toast('Acesso salvo.');
        }
      }]
    });
    $('#m-nivel', m).value = u.nivel; $('#m-status', m).value = u.status;
    $('#m-nivel', m).onchange = ev => { const p = padraoTelas(ev.target.value === 'admin' ? 'lider' : ev.target.value); m.querySelectorAll('.m-tela').forEach(c => c.checked = p.includes(c.value)); };
  }

  /* ----- Unidades (centrais e lojas) ----- */
  function abaUnidades() {
    area().innerHTML = `<div class="cartao"><h2>Cadastrar central/loja</h2><div class="grade2"><div><label>Nome</label><input id="u-nome" placeholder="Ex.: Loja 021 - Guarapari"></div>
      <div><label>Código</label><input id="u-cod" placeholder="Ex.: L021"></div></div><label>Tipo</label><select id="u-tipo"><option value="loja">Loja/filial</option><option value="central">Central</option></select>
      <button class="btn" id="u-add" style="margin-top:1rem">Cadastrar unidade</button></div>
      <div class="cartao"><h2>Unidades</h2><p class="mudo">Unidades não são apagadas: para tirar de uso, desative.</p>${tabela([
      { t: 'Nome', v: u => `<b>${esc(u.nome)}</b>` }, { t: 'Tipo', v: u => esc(u.tipo) }, { t: 'Código', v: u => esc(u.codigo) },
      { t: 'Situação', v: u => u.ativa === false ? '<span class="badge b-cinza">desativada</span>' : '<span class="badge b-ok">ativa</span>' },
      { t: 'Ações', v: u => `<button class="btn peq sec" data-un="${esc(u.id)}">Editar</button>` }], App.unidades, 'Nenhuma unidade cadastrada.')}</div>`;
    $('#u-add', area()).onclick = async () => {
      const nome = $('#u-nome').value.trim(), cod = $('#u-cod').value.trim(), tipo = $('#u-tipo').value; if (!nome) return toast('Informe o nome.', 'erro');
      const id = `${tipo}-${slug(cod || nome)}`; if (App.unidades.some(x => x.id === id)) return toast('Já existe uma unidade com esse código.', 'erro');
      await DB.salvar('unidades', id, { nome, tipo, codigo: cod, ativa: true, criadoEm: agora() });
      await registrarHistorico({ acao: 'Cadastrou unidade', entidade: 'unidade', entidadeId: id, detalhes: `${nome} (${tipo})` });
      App.unidades = (await DB.listar('unidades')).sort((a, b) => a.nome.localeCompare(b.nome)); toast('Unidade cadastrada.'); abaUnidades();
    };
    area().querySelectorAll('[data-un]').forEach(b => b.onclick = () => {
      const u = App.unidades.find(x => x.id === b.dataset.un);
      modal({
        titulo: 'Editar unidade', corpo: `<label>Nome</label><input id="e-nome" value="${esc(u.nome)}"><label>Código</label><input id="e-cod" value="${esc(u.codigo)}">
        <div class="check"><input type="checkbox" id="e-ativa" ${u.ativa !== false ? 'checked' : ''}><label for="e-ativa">Unidade ativa</label></div>`,
        acoes: [{ texto: 'Cancelar', classe: 'sec' }, {
          texto: 'Salvar', fn: async () => {
            const novo = { nome: $('#e-nome').value.trim() || u.nome, codigo: $('#e-cod').value.trim(), ativa: $('#e-ativa').checked };
            await DB.salvar('unidades', u.id, novo);
            await registrarHistorico({ acao: 'Alterou unidade', entidade: 'unidade', entidadeId: u.id, detalhes: novo.nome, antes: { nome: u.nome, ativa: u.ativa !== false }, depois: { nome: novo.nome, ativa: novo.ativa } });
            App.unidades = (await DB.listar('unidades')).sort((a, b) => a.nome.localeCompare(b.nome)); toast('Unidade salva.'); abaUnidades();
          }
        }]
      });
    });
  }

  /* ----- Importação da base de produtos (.xlsx/.csv) ----- */
  function abaBase() {
    let itens = [];
    area().innerHTML = `<div class="cartao"><h2>Importar base de produtos</h2><p class="mudo">Base atual: <b>${numero(Object.keys(App.produtos).length)}</b> produto(s). Colunas esperadas: código, fornecedor, descrição, grade, mapa, custo unitário, valor de venda. A identidade do produto é <b>código + grade (cor)</b>: o mesmo código em cores diferentes entra como produtos separados. A descrição é conferida — código + grade iguais com descrição diferente, ou repetidos no arquivo com custo diferente, viram <b>conflito</b> e não são importados até você corrigir a planilha. Alterações de preço entram na rastreabilidade.</p>
      <input type="file" id="i-arq" accept=".xlsx,.xls,.csv"><div id="i-prev"></div></div>`;
    $('#i-arq', area()).onchange = async ev => {
      const arq = ev.target.files[0]; if (!arq) return;
      try {
        if (typeof XLSX === 'undefined') await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => no(new Error('Não foi possível carregar a biblioteca de planilhas (precisa de internet).')); document.head.append(s); });
        const wb = XLSX.read(await arq.arrayBuffer(), { type: 'array' });
        const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        itens = classificar(linhas); prever();
      } catch (e) { toast(e.message || 'Arquivo inválido.', 'erro'); }
    };
    function classificar(linhas) {
      const mapa = {}, conflitos = [];
      linhas.forEach((r, idx) => {
        const n = {}; Object.keys(r).forEach(k => n[semAcento(k)] = r[k]);
        const o = {}; for (const [campo, alts] of Object.entries(COLUNAS_IMPORT)) { const k = alts.find(a => a in n); o[campo] = k !== undefined ? n[k] : ''; }
        const p = { codigo: String(o.codigo).trim(), fornecedor: String(o.fornecedor).trim(), descricao: String(o.descricao).trim(), grade: String(o.grade).trim(), mapa: String(o.mapa).trim(), custoUnitario: parseNum(o.custoUnitario), valorVenda: parseNum(o.valorVenda), linha: idx + 2 };
        if (!p.codigo) { conflitos.push({ ...p, tipo: 'erro', motivo: 'Linha sem código' }); return; }
        const id = idProd(p.codigo, p.grade);
        // Repetido no próprio arquivo (código + grade iguais): confere descrição e custo.
        if (mapa[id]) {
          const ant = mapa[id];
          if (semAcento(ant.descricao) !== semAcento(p.descricao))
            conflitos.push({ ...p, tipo: 'conflito', motivo: `Código + grade repetidos com descrição diferente (linha ${ant.linha}: "${ant.descricao}")` });
          else if (ant.custoUnitario !== p.custoUnitario || ant.valorVenda !== p.valorVenda)
            conflitos.push({ ...p, tipo: 'conflito', motivo: `Código + descrição + grade repetidos com custo/venda diferentes (linha ${ant.linha}: custo ${moeda(ant.custoUnitario)})` });
          else ant.repeticoes = (ant.repeticoes || 1) + 1; // repetição idêntica: importa uma vez só
          return;
        }
        const at = App.produtos[id];
        // Já existe na base com descrição diferente: conflito, não sobrescreve calado.
        if (at && semAcento(at.descricao) !== semAcento(p.descricao)) {
          conflitos.push({ ...p, tipo: 'conflito', motivo: `Já existe na base como "${at.descricao}" (mesmo código + grade, descrição diferente)` });
          return;
        }
        p.at = at || null;
        p.tipo = !at ? 'novo' : CAMPOS_PROD.some(c => String(at[c] ?? '') !== String(p[c] ?? '')) ? 'atualizado' : 'igual';
        mapa[id] = p;
      });
      return [...Object.values(mapa), ...conflitos];
    }
    function prever() {
      const c = t => itens.filter(i => i.tipo === t).length;
      const precos = itens.filter(i => i.at && (i.at.custoUnitario !== i.custoUnitario || i.at.valorVenda !== i.valorVenda)).length;
      const conf = itens.filter(i => i.tipo === 'conflito');
      $('#i-prev', area()).innerHTML = `<h3>Prévia</h3><p><b>${c('novo')}</b> novo(s) · <b>${c('atualizado')}</b> a atualizar (<b>${precos}</b> com alteração de preço) · <b>${c('igual')}</b> sem mudança · <b>${c('conflito')}</b> conflito(s) (NÃO importados) · <b>${c('erro')}</b> linha(s) sem código (ignoradas)</p>
        ${conf.length ? `<div class="alerta">⚠ <b>${conf.length} conflito(s)</b> — corrija a planilha e importe de novo para incluí-los:<br>${conf.slice(0, 15).map(i => `Linha ${i.linha}: <b>${esc(i.codigo)}</b> ${esc(i.descricao)} (${esc(i.grade || 'sem grade')}) — ${esc(i.motivo)}`).join('<br>')}${conf.length > 15 ? `<br>… e mais ${conf.length - 15}.` : ''}</div>` : ''}
        ${tabela([{ t: 'Situação', v: i => `<span class="badge ${i.tipo === 'novo' ? 'b-ok' : i.tipo === 'atualizado' ? 'b-aviso' : 'b-cinza'}">${i.tipo}</span>` }, { t: 'Código', v: i => esc(i.codigo) }, { t: 'Descrição', v: i => esc(i.descricao) }, { t: 'Grade', v: i => esc(i.grade) },
        { t: 'Custo', v: i => (i.at && i.at.custoUnitario !== i.custoUnitario ? `${moeda(i.at.custoUnitario)} → ` : '') + moeda(i.custoUnitario) }, { t: 'Venda', v: i => (i.at && i.at.valorVenda !== i.valorVenda ? `${moeda(i.at.valorVenda)} → ` : '') + moeda(i.valorVenda) }], itens.slice(0, 10), 'Nenhuma linha válida.')}
        <p class="mudo">Mostrando as 10 primeiras linhas.</p><button class="btn" id="i-ok" ${c('novo') + c('atualizado') ? '' : 'disabled'}>Confirmar importação</button>`;
      $('#i-ok', area()).onclick = executar;
    }
    async function executar() {
      const alvo = itens.filter(i => i.tipo === 'novo' || i.tipo === 'atualizado'), ops = []; let precos = 0;
      alvo.forEach(p => {
        ops.push({ col: 'produtos', id: idProd(p.codigo, p.grade), dados: { codigo: p.codigo, fornecedor: p.fornecedor, descricao: p.descricao, grade: p.grade, mapa: p.mapa, custoUnitario: p.custoUnitario, valorVenda: p.valorVenda, atualizadoEm: agora(), atualizadoPor: App.perfil.nomeUsuario } });
        if (p.at) ['custoUnitario', 'valorVenda'].forEach(c => { if (p.at[c] !== p[c]) { precos++; ops.push({ col: 'rastreabilidadePrecos', dados: docPreco(p, c, p.at[c], p[c], 'importacao') }); } });
      });
      const n = itens.filter(i => i.tipo === 'novo').length, a = itens.filter(i => i.tipo === 'atualizado').length;
      $('#i-ok', area()).disabled = true;
      try {
        await DB.lote(ops);
        await registrarHistorico({ acao: 'Importou base de produtos', entidade: 'produtos', detalhes: `${n} novo(s), ${a} atualizado(s), ${precos} alteração(ões) de preço` });
        await recarregarProdutos(); itens = [];
        $('#i-prev', area()).innerHTML = `<div class="alerta">✔ Importação concluída: <b>${n}</b> importado(s) como novos, <b>${a}</b> atualizado(s), <b>${precos}</b> alteração(ões) de preço registradas na rastreabilidade.</div>`;
      } catch (e) { toast(traduzirErro(e), 'erro'); $('#i-ok', area()).disabled = false; }
    }
  }

  /* ----- Importar divergências (migração de planilha, com prévia) ----- */
  function abaImportarDiv() {
    let itens = [];
    const unis = App.unidades.filter(u => u.ativa !== false);
    area().innerHTML = `<div class="cartao"><h2>Importar divergências (migração)</h2>
      <p class="mudo">Traz pendências e resolvidas de uma planilha preparada (colunas: status, codigo, descricao, grade, mapa, fornecedor, situacao, quantidade, custo, valor de venda, observacao, data, solucao). Resolvidas sem data entram com a data da migração, marcadas como migradas. Confira a prévia antes de confirmar — nada é apagado depois.</p>
      <label>Unidade de origem</label><select id="d-un">${unis.map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')}</select>
      <label>Arquivo</label><input type="file" id="d-arq" accept=".xlsx,.xls,.csv"><div id="d-prev"></div></div>`;
    $('#d-arq', area()).onchange = async ev => {
      const arq = ev.target.files[0]; if (!arq) return;
      try {
        if (typeof XLSX === 'undefined') await new Promise((ok, no) => { const s2 = document.createElement('script'); s2.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s2.onload = ok; s2.onerror = () => no(new Error('Não foi possível carregar a biblioteca de planilhas (precisa de internet).')); document.head.append(s2); });
        const wb = XLSX.read(await arq.arrayBuffer(), { type: 'array' });
        const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        itens = linhas.map((r, idx) => {
          const n = {}; Object.keys(r).forEach(k => n[semAcento(k)] = r[k]);
          const g = (...ks) => { const k = ks.find(x => x in n); return k !== undefined ? n[k] : ''; };
          return {
            linha: idx + 2, status: String(g('status')).trim().toLowerCase(), codigo: String(g('codigo')).trim(),
            descricao: String(g('descricao')).trim(), grade: String(g('grade')).trim(), mapa: String(g('mapa', 'grandeza')).trim(),
            fornecedor: String(g('fornecedor')).trim(), situacao: String(g('situacao', 'divergencia')).trim().toUpperCase(),
            quantidade: parseNum(g('quantidade')) || 1, custo: parseNum(g('custo', 'custo unitario')), venda: parseNum(g('valor de venda', 'venda')),
            observacao: String(g('observacao', 'ocorrencia', 'erro')).trim(), data: String(g('data')).trim(), solucao: String(g('solucao')).trim()
          };
        }).filter(i => i.codigo && ['pendente', 'resolvido'].includes(i.status) && ['FALTA', 'SOBRA'].includes(i.situacao));
        prever();
      } catch (e) { toast(e.message || 'Arquivo inválido.', 'erro'); }
    };
    function prever() {
      const pend = itens.filter(i => i.status === 'pendente'), res = itens.filter(i => i.status === 'resolvido');
      const soma = (arr, sit) => arr.filter(i => i.situacao === sit).reduce((s2, i) => s2 + i.quantidade * i.custo, 0);
      const un = unis.find(u => u.id === $('#d-un', area()).value);
      const jaTem = App.divergencias.filter(d => d.unidadeId === un.id && ['pendente', 'resolvido'].includes(d.status)).length;
      $('#d-prev', area()).innerHTML = `<h3>Prévia da migração para ${esc(un.nome)}</h3>
        <p><b>${pend.length}</b> pendência(s) — FALTA ${moeda(soma(pend, 'FALTA'))} · SOBRA ${moeda(soma(pend, 'SOBRA'))}<br>
        <b>${res.length}</b> resolvida(s) — FALTA ${moeda(soma(res, 'FALTA'))} · SOBRA ${moeda(soma(res, 'SOBRA'))}</p>
        ${jaTem ? `<div class="alerta">⚠ Esta unidade já tem <b>${jaTem}</b> divergência(s) no sistema. Importar de novo <b>duplica</b> os registros. Só confirme se tiver certeza.</div>` : ''}
        ${tabela([{ t: 'Status', v: i => esc(i.status) }, { t: 'Código', v: i => esc(i.codigo) }, { t: 'Descrição', v: i => esc(i.descricao) }, { t: 'Grade', v: i => esc(i.grade) },
          { t: 'Situação', v: i => badgeSit(i.situacao) }, { t: 'Qtd', v: i => numero(i.quantidade) }, { t: 'Custo', v: i => moeda(i.custo) }, { t: 'Data', v: i => esc(i.data || '—') }], itens.slice(0, 10), 'Nenhuma linha válida.')}
        <p class="mudo">Mostrando as 10 primeiras linhas.</p>
        <button class="btn" id="d-ok" ${itens.length ? '' : 'disabled'}>Confirmar migração</button>`;
      $('#d-ok', area()).onclick = executar;
    }
    async function executar() {
      const un = unis.find(u => u.id === $('#d-un', area()).value);
      const jaTem = App.divergencias.filter(d => d.unidadeId === un.id && ['pendente', 'resolvido'].includes(d.status)).length;
      if (jaTem && !(await perguntar(`A unidade ${un.nome} já tem ${jaTem} divergência(s). Importar mesmo assim vai duplicar registros. Continuar?`, 'Importar mesmo assim'))) return;
      if (!(await perguntar(`Importar ${itens.length} divergência(s) para ${un.nome}?`, 'Confirmar migração'))) return;
      const agoraISO = agora(), nome = App.perfil.nomeUsuario;
      const ops = itens.map(i => {
        const dataISO = (() => {
          if (!i.data) return agoraISO;
          const txt = String(i.data).trim();
          let d = null;
          if (/^\d{4}-\d{2}-\d{2}/.test(txt)) d = new Date(txt.slice(0, 10) + 'T12:00:00');
          else if (/^\d{2}\/\d{2}\/\d{4}/.test(txt)) { const [dd, mm, aa] = txt.slice(0, 10).split('/'); d = new Date(`${aa}-${mm}-${dd}T12:00:00`); }
          else if (!isNaN(Number(txt)) && Number(txt) > 20000) d = new Date(Math.round((Number(txt) - 25569) * 864e5)); // serial do Excel
          else d = new Date(txt);
          return d && !isNaN(d) ? d.toISOString() : agoraISO;
        })();
        return { col: 'divergencias', dados: {
          unidadeId: un.id, unidadeNome: un.nome, codigoProduto: i.codigo, descricao: i.descricao, grade: i.grade, mapa: i.mapa, fornecedor: i.fornecedor,
          situacao: i.situacao, quantidade: i.quantidade, observacao: i.observacao, custoCongelado: i.custo, valorVendaCongelado: i.venda,
          status: i.status, criadoPor: 'MIGRACAO', criadoPorId: App.usuario.uid, criadoEm: dataISO,
          confirmadoEm: dataISO, confirmadoPor: 'MIGRACAO', migrado: true,
          resolvidoPor: i.status === 'resolvido' ? 'MIGRACAO' : null, resolvidoEm: i.status === 'resolvido' ? agoraISO : null,
          observacaoResolucao: i.status === 'resolvido' ? (i.solucao || 'Migrado da planilha') : '', diasParaResolver: i.status === 'resolvido' ? 0 : null
        } };
      });
      const pend = itens.filter(i => i.status === 'pendente').length, res = itens.length - pend;
      $('#d-ok', area()).disabled = true;
      try {
        await DB.lote(ops);
        await registrarHistorico({ acao: 'Migrou divergências da planilha', entidade: 'divergencias', detalhes: `${pend} pendência(s) e ${res} resolvida(s) para ${un.nome}`, unidadeId: un.id });
        $('#d-prev', area()).innerHTML = `<div class="alerta">✔ Migração concluída: <b>${pend}</b> pendência(s) e <b>${res}</b> resolvida(s) importadas para ${esc(un.nome)}. Confira o Painel.</div>`;
        itens = [];
      } catch (e) { toast(traduzirErro(e), 'erro'); $('#d-ok', area()).disabled = false; }
    }
  }

  /* ----- Recalcular valores congelados (com prévia) ----- */
  function abaRecalculo() {
    area().innerHTML = `<div class="cartao"><h2>Recalcular valores congelados</h2><p class="mudo">Troca o custo e o valor de venda congelados das divergências pelos valores ATUAIS da base. O valor original fica guardado e o recálculo entra no histórico e na rastreabilidade.</p>
      <label>Modo</label><select id="rc-modo"><option value="uma">Uma divergência específica</option><option value="produto">Por produto (todas as pendências do código)</option><option value="periodo">Por período</option></select>
      <div id="rc-campos"></div><button class="btn" id="rc-prev" style="margin-top:1rem">Gerar prévia</button><div id="rc-res"></div></div>`;
    const campos = () => {
      const m = $('#rc-modo', area()).value;
      $('#rc-campos', area()).innerHTML = m === 'uma' ? `<label>Código do produto</label><input id="rc-cod"><label>Divergência</label><select id="rc-div"><option value="">Digite o código…</option></select>`
        : m === 'produto' ? `<label>Código do produto</label><input id="rc-cod">` : `<div class="grade2"><div><label>De</label><input type="date" id="rc-de"></div><div><label>Até</label><input type="date" id="rc-ate"></div></div>`;
      const cod = $('#rc-cod', area());
      if (m === 'uma') cod.oninput = () => {
        const l = App.divergencias.filter(d => d.status !== 'cancelado' && semAcento(d.codigoProduto) === semAcento(cod.value));
        $('#rc-div', area()).innerHTML = l.length ? l.map(d => `<option value="${esc(d.id)}">${esc(d.unidadeNome)} · ${esc(d.situacao)} ${d.quantidade} · ${esc(d.status)} · ${dataCurta(d.criadoEm)}</option>`).join('') : '<option value="">Nenhuma divergência com esse código</option>';
      };
    };
    $('#rc-modo', area()).onchange = campos; campos();
    $('#rc-prev', area()).onclick = () => {
      const m = $('#rc-modo', area()).value; let l = App.divergencias.filter(d => d.status !== 'cancelado');
      if (m === 'uma') l = l.filter(d => d.id === $('#rc-div', area()).value);
      else if (m === 'produto') l = l.filter(d => d.status === 'pendente' && semAcento(d.codigoProduto) === semAcento($('#rc-cod', area()).value));
      else l = l.filter(d => noPeriodo(d.criadoEm, $('#rc-de', area()).value, $('#rc-ate', area()).value));
      const alvos = l.map(d => ({ d, p: App.produtos[idProd(d.codigoProduto, d.grade)] })).filter(x => x.p && (x.p.custoUnitario !== x.d.custoCongelado || x.p.valorVenda !== x.d.valorVendaCongelado));
      const delta = alvos.reduce((s, x) => s + (x.p.custoUnitario - x.d.custoCongelado) * x.d.quantidade, 0);
      $('#rc-res', area()).innerHTML = `<h3>Prévia</h3>${tabela([
        { t: 'Divergência', v: x => `<b>${esc(x.d.codigoProduto)}</b> ${esc(x.d.descricao)}<br><small class="mudo">${esc(x.d.unidadeNome)} · ${esc(x.d.status)} · qtd ${x.d.quantidade}</small>` },
        { t: 'Custo', v: x => `era ${moeda(x.d.custoCongelado)} → vai virar <b>${moeda(x.p.custoUnitario)}</b>` }, { t: 'Venda', v: x => `era ${moeda(x.d.valorVendaCongelado)} → vai virar <b>${moeda(x.p.valorVenda)}</b>` }
      ], alvos, 'Nada a recalcular: os valores congelados já são iguais aos da base.')}${alvos.length ? `<p>Impacto no valor total (custo × qtd): <b>${moeda(delta)}</b></p><button class="btn verm" id="rc-ok">Confirmar recálculo de ${alvos.length} divergência(s)</button>` : ''}`;
      const ok = $('#rc-ok', area()); if (ok) ok.onclick = async () => {
        ok.disabled = true; const ops = [];
        alvos.forEach(({ d, p }) => {
          ops.push({ col: 'divergencias', id: d.id, dados: { custoCongelado: p.custoUnitario, valorVendaCongelado: p.valorVenda, custoOriginal: d.custoOriginal ?? d.custoCongelado, valorVendaOriginal: d.valorVendaOriginal ?? d.valorVendaCongelado, recalculadoEm: agora(), recalculadoPor: App.perfil.nomeUsuario } });
          if (p.custoUnitario !== d.custoCongelado) ops.push({ col: 'rastreabilidadePrecos', dados: docPreco(d, 'custoUnitario', d.custoCongelado, p.custoUnitario, 'recalculo', d.id) });
          if (p.valorVenda !== d.valorVendaCongelado) ops.push({ col: 'rastreabilidadePrecos', dados: docPreco(d, 'valorVenda', d.valorVendaCongelado, p.valorVenda, 'recalculo', d.id) });
          ops.push({ col: 'historico', dados: { usuarioId: App.usuario.uid, usuarioNome: App.perfil.nomeUsuario, acao: 'Recalculou valores', entidade: 'divergencia', entidadeId: d.id, detalhes: resumoDiv(d), antes: { custo: d.custoCongelado, venda: d.valorVendaCongelado }, depois: { custo: p.custoUnitario, venda: p.valorVenda }, unidadeId: d.unidadeId, criadoEm: agora() } });
        });
        try { await DB.lote(ops); toast('Recálculo concluído.'); $('#rc-res', area()).innerHTML = `<div class="alerta">✔ ${alvos.length} divergência(s) recalculada(s). Valores originais preservados.</div>`; }
        catch (e) { toast(traduzirErro(e), 'erro'); ok.disabled = false; }
      };
    };
  }

  /* ----- Parâmetros do macro: base de inventário POR UNIDADE ----- */
  function abaConfig() {
    const unis = App.unidades.filter(u => u.ativa !== false);
    const geral = unis.reduce((s2, u) => s2 + (Number(u.baseInventario) || 0), 0);
    area().innerHTML = `<div class="cartao"><h2>Parâmetros do macro — base de inventário por unidade</h2>
      <p class="mudo">Base = valor total (R$) do estoque inventariado de cada central/loja. O painel usa a base da(s) unidade(s) selecionada(s); sem seleção, soma todas. % divergência = (falta + sobra em aberto) ÷ base. Atualize só quando houver inventário geral novo.</p>
      ${unis.map(u => `<label>${esc(u.nome)} — base de inventário (R$)</label><input type="number" min="0" step="0.01" data-base="${esc(u.id)}" value="${Number(u.baseInventario) || 0}">`).join('') || '<p class="vazio">Nenhuma unidade ativa.</p>'}
      <p style="margin-top:1rem">Base geral (soma de todas): <b>${moeda(geral)}</b></p>
      <button class="btn" id="c-ok" style="margin-top:.5rem">Salvar parâmetros</button></div>`;
    $('#c-ok', area()).onclick = async () => {
      for (const inp of area().querySelectorAll('[data-base]')) {
        const u = App.unidades.find(x => x.id === inp.dataset.base);
        const v = Number(inp.value) || 0;
        if ((Number(u.baseInventario) || 0) === v) continue;
        await DB.salvar('unidades', u.id, { baseInventario: v });
        await registrarHistorico({ acao: 'Alterou parâmetro', entidade: 'unidade', entidadeId: u.id, detalhes: 'Base de inventário de ' + u.nome, antes: { baseInventario: Number(u.baseInventario) || 0 }, depois: { baseInventario: v } });
        u.baseInventario = v;
      }
      toast('Parâmetros salvos.'); abaConfig();
    };
  }

  mostrar();
  return () => pararUsuarios && pararUsuarios();
};

/* ============================================================
   RASTREABILIDADE INTELIGENTE DE PREÇOS (só administrador geral)
   ============================================================ */
TELAS.rastreabilidade = function (el) {
  let dados = [], pronto = false;
  el.innerHTML = `<div class="cartao"><div class="filtros" id="flt"></div></div><div class="cartao" id="lst"></div>`;
  let ler = () => ({});
  const montar = () => {
    ler = montarFiltros($('#flt', el), [
      { id: 'us', rotulo: 'Usuário', tipo: 'select', opcoes: [['', 'Todos'], ...[...new Set(dados.map(r => r.usuarioNome))].sort().map(u => [u, u])] },
      { id: 'prod', rotulo: 'Produto (código/descrição)', tipo: 'text', ph: 'Buscar produto' }, { id: 'de', rotulo: 'De', tipo: 'date' }, { id: 'ate', rotulo: 'Até', tipo: 'date' }
    ], desenhar);
  };
  function desenhar() {
    const f = ler(), b = semAcento(f.prod);
    const l = dados.filter(r => (!f.us || r.usuarioNome === f.us) && (!b || semAcento(r.codigoProduto).includes(b) || semAcento(r.descricao).includes(b)) && noPeriodo(r.criadoEm, f.de, f.ate))
      .sort((a, c) => c.criadoEm.localeCompare(a.criadoEm)).map(r => ({ ...r, _cls: Math.abs(r.variacaoPercentual || 0) > 20 ? 'alto' : '' }));
    const grandes = l.filter(r => r._cls).length;
    $('#lst', el).innerHTML = `<p class="mudo">${l.length} alteração(ões)${grandes ? ` — <b class="erro">${grandes} com variação acima de 20%</b>` : ''}</p>` + tabela([
      { t: 'Data/hora', v: r => dataHora(r.criadoEm) }, { t: 'Quem alterou', v: r => `<b>${esc(r.usuarioNome)}</b>` },
      { t: 'Produto', v: r => `${esc(r.codigoProduto)} — ${esc(r.descricao)}` }, { t: 'Campo', v: r => r.campo === 'custoUnitario' ? 'Custo unitário' : 'Valor de venda' },
      { t: 'Antes', v: r => moeda(r.valorAntes) }, { t: 'Depois', v: r => moeda(r.valorDepois) },
      { t: 'Variação', v: r => r.variacaoPercentual === null || r.variacaoPercentual === undefined ? '—' : `<span class="badge ${r._cls ? 'b-falta' : 'b-cinza'}">${r.variacaoPercentual > 0 ? '+' : ''}${r.variacaoPercentual.toLocaleString('pt-BR')}%</span>` },
      { t: 'Origem', v: r => esc(r.origemAlteracao) }
    ], l, 'Nenhuma alteração de preço registrada.');
  }
  return DB.observar('rastreabilidadePrecos', l => { dados = l; if (!pronto) { montar(); pronto = true; } desenhar(); }, { limite: 1000 });
};
