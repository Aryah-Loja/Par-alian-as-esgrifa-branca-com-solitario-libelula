/* Busca, favoritos e lembranças por data. Todos os registros usam o backup existente. */
function normalizarBuscaMemoria(texto) { return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function chaveFavoritoMemoria(id) { return 'aurora_favorito_item:' + encodeURIComponent(id); }
function aniversarioMemoria(data, hoje = new Date()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return false;
    const origem = new Date(data + 'T12:00:00');
    return Number.isFinite(origem.getTime()) && origem.getDate() === Number(data.slice(-2)) && origem.getDate() === hoje.getDate() && (origem.getFullYear() !== hoje.getFullYear() || origem.getMonth() !== hoje.getMonth()) && origem < hoje;
}
let acervoAtual = [], acervoFavoritos = new Set(), acervoSequencia = 0;
async function carregarFavoritosMemoria() {
    const rows = await db.configuracoes.where('chave').startsWith('aurora_favorito_item:').toArray();
    acervoFavoritos = new Set(rows.map(row => { try { return JSON.parse(row.valor); } catch (_) { return null; } }).filter(x => x?.ativo).map(x => x.id));
}
async function alternarFavoritoMemoria(id) {
    const ativo = !acervoFavoritos.has(id);
    let anterior = null;
    try { anterior = JSON.parse(await obterConfiguracao(chaveFavoritoMemoria(id)) || 'null'); } catch (_) { /* recupera somente a preferência inválida */ }
    const item = { id, ativo, atualizadoEm: Math.max(Date.now(), Number(anterior?.atualizadoEm || 0) + 1) };
    if (!await salvarConfiguracao(chaveFavoritoMemoria(id), JSON.stringify(item))) throw new Error('Não foi possível guardar este favorito. Tente novamente.');
    if (ativo) acervoFavoritos.add(id); else acervoFavoritos.delete(id);
    window.dispatchEvent(new Event('poloni:favoritos-alterados'));
}
function botaoFavoritoMemoria(id) {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'acervo-favorito';
    const atualizar = () => { const ativo = acervoFavoritos.has(id); btn.textContent = ativo ? '♥ Favorito' : '♡ Favoritar'; btn.setAttribute('aria-pressed', String(ativo)); btn.setAttribute('aria-label', ativo ? 'Remover dos favoritos' : 'Guardar nos favoritos'); };
    btn.dataset.acervoFavorito = id; atualizar();
    btn.addEventListener('click', async evt => { evt.stopPropagation(); btn.disabled = true; try { await alternarFavoritoMemoria(id); } catch (e) { const status = document.getElementById('acervoStatus'); if (status) status.textContent = e.message; } finally { btn.disabled = false; atualizar(); } });
    return btn;
}
async function montarIndiceMemorias() {
    const itens = [];
    if (typeof HISTORIA_SECOES_NAV !== 'undefined') for (const secao of HISTORIA_SECOES_NAV) itens.push({ id: 'secao:' + secao.id, titulo: secao.nome, texto: '', tipo: 'Seção', alvo: secao.id });
    if (typeof TIMELINE_MARCOS !== 'undefined') TIMELINE_MARCOS.forEach((item, i) => itens.push({ id: 'timeline:' + i, titulo: item.data || 'Nossa história', texto: item.texto || '', tipo: 'Linha do tempo', alvo: 'secaoTimelineHistoria', marco: i }));
    if (typeof MAPA_LUGARES !== 'undefined') MAPA_LUGARES.forEach((item, i) => itens.push({ id: 'mapa:' + i, titulo: item.nome, texto: [item.cidade, item.texto].filter(Boolean).join(' '), tipo: 'Lugar', alvo: 'secaoMapaHistoria' }));
    const configs = await db.configuracoes.toArray();
    for (const row of configs) {
        if (!/^(aurora_mesversario_item:|aurora_recado_item:)/.test(row.chave)) continue;
        let item; try { item = JSON.parse(row.valor); } catch (_) { continue; }
        if (!item || typeof item !== 'object' || item.excluidoEm) continue;
        const carta = row.chave.startsWith('aurora_mesversario_item:'), recado = row.chave.startsWith('aurora_recado_item:');
        itens.push({ id: row.chave, titulo: carta ? String(item.titulo || `${item.mes} meses de nós`) : 'Recadinho', texto: String(item.texto || ''), data: String(item.data || item.enviadoEm || '').slice(0, 10), tipo: carta ? 'Carta' : 'Recado', alvo: carta ? 'secaoMesversariosHistoria' : 'recadoHistoricoWrap' });
    }
    try {
        for (const item of await obterMensagensMural()) if (!item.excluidoEm) itens.push({ id: 'aurora_mural_item:' + item.id, titulo: 'Texto do mural', texto: item.texto, data: String(item.data || '').slice(0, 10), tipo: 'Mural', alvo: 'secaoMuralHistoria' });
    } catch (_) { /* demais lembranças permanecem pesquisáveis */ }
    try {
        const galeria = typeof galeriaCarregarManifesto === 'function' ? await galeriaCarregarManifesto() : [];
        for (const item of galeria || []) itens.push({ id: 'galeria:' + item.numero, titulo: typeof GALERIA_LEGENDAS !== 'undefined' && GALERIA_LEGENDAS[item.numero] || `Lembrança ${item.numero}`, texto: '', tipo: item.tipo === 'video' ? 'Vídeo' : 'Foto', numero: item.numero, pagina: 'galeria.html' });
    } catch (_) { /* A busca textual local continua sem internet. */ }
    return itens;
}
function abrirItemAcervo(item) {
    if (item.pagina) { location.href = item.pagina + '#memoria-' + item.numero; return; }
    if (location.pathname.endsWith('galeria.html') || location.pathname.endsWith('checklist.html')) { location.href = 'index.html#' + item.alvo; return; }
    if (item.tipo === 'Recado' && typeof abrirRecadoCompose === 'function') { abrirRecadoCompose(false); alternarHistoricoRecados(); return; }
    if (item.tipo === 'Mural' && typeof abrirMural === 'function') { abrirMural(); return; }
    const carta = [...document.querySelectorAll('[data-memoria-id]')].find(el => el.dataset.memoriaId === item.id);
    if (carta) { const leitura = carta.querySelector('details'); if (leitura) leitura.open = true; carta.scrollIntoView({ block: 'center' }); carta.querySelector('summary')?.focus({ preventScroll: true }); return; }
    const secao = document.getElementById(item.alvo); if (!secao) return;
    secao.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    if (Number.isInteger(item.marco) && typeof abrirEstrelaModal === 'function') abrirEstrelaModal(item.marco);
}
function renderizarBuscaAcervo() {
    const lista = document.getElementById('acervoResultados'); if (!lista) return;
    const texto = normalizarBuscaMemoria(document.getElementById('acervoBusca')?.value);
    const favoritos = document.getElementById('acervoSoFavoritos')?.checked;
    const encontrados = acervoAtual.filter(item => (!texto || normalizarBuscaMemoria(item.titulo + ' ' + item.texto + ' ' + item.tipo + ' ' + (item.data || '') + ' ' + (item.data || '').split('-').reverse().join('/')).includes(texto)) && (!favoritos || acervoFavoritos.has(item.id)));
    lista.replaceChildren();
    const status = document.getElementById('acervoStatus'); status.textContent = encontrados.length ? `${encontrados.length} ${encontrados.length === 1 ? 'lembrança encontrada' : 'lembranças encontradas'}` : 'Nenhuma lembrança encontrada. Tente outra palavra.';
    for (const item of encontrados.slice(0, 60)) {
        const card = document.createElement('article'); card.className = 'acervo-resultado';
        const info = document.createElement('div'); const label = document.createElement('small'); label.textContent = item.tipo + (item.data ? ' · ' + item.data.split('-').reverse().join('/') : '');
        const abrir = document.createElement('button'); abrir.className = 'acervo-abrir'; abrir.type = 'button'; abrir.textContent = item.titulo; abrir.addEventListener('click', () => abrirItemAcervo(item));
        const preview = document.createElement('p'); preview.textContent = item.texto.slice(0, 130) + (item.texto.length > 130 ? '…' : '');
        info.append(label, abrir, preview); card.append(info, botaoFavoritoMemoria(item.id)); lista.append(card);
    }
    if (encontrados.length > 60) status.textContent += '. Escreva mais uma palavra para refinar a busca.';
}
async function atualizarAcervo() {
    const sequencia = ++acervoSequencia; await carregarFavoritosMemoria(); const itens = await montarIndiceMemorias(); if (sequencia !== acervoSequencia) return;
    acervoAtual = itens; renderizarBuscaAcervo();
    const hoje = document.getElementById('acervoNesteDia'); if (hoje) {
        hoje.replaceChildren();
        for (const item of itens.filter(item => aniversarioMemoria(item.data)).slice(0, 5)) { const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Neste dia: ' + item.titulo; btn.addEventListener('click', () => abrirItemAcervo(item)); hoje.append(btn); }
    }
}
function iniciarAcervo() {
    if (!document.getElementById('romancePage') && !document.getElementById('acervoStatus')) {
        const status = document.createElement('p'); status.id = 'acervoStatus'; status.className = 'acervo-feedback'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); document.body.append(status);
    }
    const historia = document.getElementById('romancePage');
    if (historia && !document.getElementById('acervoMemorias')) {
        const secao = document.createElement('section'); secao.id = 'acervoMemorias'; secao.className = 'acervo-secao mt-5'; secao.setAttribute('aria-labelledby', 'acervoTitulo');
        secao.innerHTML = '<h2 id="acervoTitulo" class="romance-section-title">Reencontrar nossas memórias</h2><div id="acervoNesteDia" class="acervo-neste-dia"></div><details class="acervo-painel"><summary>Buscar lembranças e ver favoritos</summary><label for="acervoBusca">Uma palavra, lugar ou data</label><input id="acervoBusca" type="search" maxlength="150" placeholder="Por exemplo: viagem, carta, Colina"><label class="acervo-filtro"><input id="acervoSoFavoritos" type="checkbox"> Só favoritos</label><p id="acervoStatus" role="status" aria-live="polite"></p><div id="acervoResultados"></div></details>';
        const primeiro = historia.querySelector('[id^="secao"]'); historia.insertBefore(secao, primeiro);
        let debounce; secao.querySelector('#acervoBusca').addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(renderizarBuscaAcervo, 180); }); secao.querySelector('#acervoSoFavoritos').addEventListener('change', renderizarBuscaAcervo);
        const nav = document.createElement('nav'); nav.className = 'acervo-nav'; nav.setAttribute('aria-label', 'Atalhos das memórias');
        for (const [nome, alvo] of [['Buscar', 'acervoMemorias'], ['Cartas', 'secaoMesversariosHistoria'], ['Mapa', 'secaoMapaHistoria']]) { const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = nome; btn.addEventListener('click', () => { document.getElementById(alvo)?.scrollIntoView({ block: 'start' }); if (alvo === 'acervoMemorias') { secao.querySelector('details').open = true; secao.querySelector('input').focus({ preventScroll: true }); } }); nav.append(btn); }
        const fotos = document.createElement('a'); fotos.href = 'galeria.html'; fotos.textContent = 'Fotos'; nav.append(fotos); document.body.append(nav);
        const visibilidade = () => { nav.hidden = getComputedStyle(historia).display === 'none'; };
        new MutationObserver(visibilidade).observe(historia, { attributes: true, attributeFilter: ['style', 'class'] }); visibilidade();
    }
    if (historia) atualizarAcervo().catch(() => { const status = document.getElementById('acervoStatus'); if (status) status.textContent = 'A busca não carregou agora. Suas memórias continuam guardadas.'; });
    window.addEventListener('poloni:favoritos-alterados', () => {
        if (document.getElementById('acervoSoFavoritos')?.checked) renderizarBuscaAcervo();
        for (const btn of document.querySelectorAll('[data-acervo-favorito]')) {
            const ativo = acervoFavoritos.has(btn.dataset.acervoFavorito);
            btn.textContent = ativo ? '♥ Favorito' : '♡ Favoritar'; btn.setAttribute('aria-pressed', String(ativo)); btn.setAttribute('aria-label', ativo ? 'Remover dos favoritos' : 'Guardar nos favoritos');
        }
    });
    carregarFavoritosMemoria().then(() => window.dispatchEvent(new Event('poloni:favoritos-alterados'))).catch(() => {});
    for (const evento of ['poloni:acervo-alterado', 'poloni:nuvem-atualizada']) window.addEventListener(evento, () => atualizarAcervo().catch(() => {}));
    if (historia) {
        const status = document.createElement('div'); status.className = 'acervo-sync'; status.innerHTML = '<p id="acervoSyncTexto" role="status" aria-live="polite">Memórias neste aparelho. Conferindo a cópia protegida.</p><button type="button">Conferir salvamento</button>';
        historia.querySelector('.text-center')?.append(status);
        window.addEventListener('poloni:estado-sync', evt => {
            const nomes = { local:'Guardado neste aparelho. A nuvem ainda não foi conferida.', pendente:'Guardado neste aparelho. Aguardando envio.', enviando:'Enviando para a cópia protegida…', confirmado:'Guardado neste aparelho e confirmado na nuvem.' };
            status.querySelector('p').textContent = evt.detail.detalhe || nomes[evt.detail.estado] || nomes.local;
        });
        status.querySelector('button').addEventListener('click', async evt => {
            const btn = evt.currentTarget; btn.disabled = true;
            try { if (navigator.onLine === false) throw new Error('Sem internet. As memórias continuam neste aparelho.');
                if (window.__auroraSyncDirtyMemoria || await obterConfiguracao('aurora_sync_dirty') === '1') await publicarComIndicadorVisivel(); else await sincronizarNaAbertura();
            } catch (e) { status.querySelector('p').textContent = e.message; } finally { btn.disabled = false; }
        });
    }
    if (window.POLONI_SERVIDOR) {
        window.addEventListener('poloni:sessao-expirada', () => {
            if (document.getElementById('acervoRenovarSessao')) return;
            const aviso = document.createElement('aside'); aviso.id = 'acervoRenovarSessao'; aviso.className = 'acervo-sessao'; aviso.setAttribute('role', 'alert');
            const texto = document.createElement('p'); texto.textContent = 'Sua sessão terminou. As alterações continuam neste aparelho. Entre novamente para salvá-las na nuvem.';
            const entrar = document.createElement('a'); entrar.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); entrar.textContent = 'Entrar novamente'; aviso.append(texto, entrar); document.body.append(aviso);
        });
        const sair = document.createElement('form'); sair.method = 'post'; sair.action = '/auth/logout'; sair.className = 'acervo-sair'; const btn = document.createElement('button'); btn.textContent = 'Sair das memórias'; sair.append(btn); document.body.append(sair);
    }
}
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', iniciarAcervo);
if (typeof module !== 'undefined' && module.exports) module.exports = { normalizarBuscaMemoria, chaveFavoritoMemoria, aniversarioMemoria };
