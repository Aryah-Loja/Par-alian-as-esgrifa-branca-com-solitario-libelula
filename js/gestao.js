/* Painel de manutenção: leitura e verificação, sem exclusão automática de memórias. */
let gestaoOcupada = false;
function tamanhoGestao(bytes) { return Number(bytes || 0) >= 1e9 ? (bytes / 1e9).toFixed(2) + ' GB' : (Number(bytes || 0) / 1e6).toFixed(2) + ' MB'; }
function mensagemGestao(texto, erro = false) { const el = document.getElementById('gestaoStatus'); if (el) { el.textContent = texto; el.className = 'save-status ' + (erro ? 'err' : 'ok'); } }
async function executarGestao(action) {
    if (gestaoOcupada) return;
    if (window.__auroraSuprimirSyncDiagnostico) { mensagemGestao('Aguarde a verificação do aparelho terminar antes de alterar as preferências ou preparar outra cópia.'); return; }
    gestaoOcupada = true; document.querySelectorAll('#gestaoMemorias button').forEach(el => { el.disabled = true; });
    try { await action(); } catch (error) { mensagemGestao(error.message || 'Não foi possível concluir. Nenhuma memória foi apagada.', true); }
    finally { gestaoOcupada = false; document.querySelectorAll('#gestaoMemorias button').forEach(el => { el.disabled = false; }); }
}
function linhaGestao(label, value) {
    const row = document.createElement('div'); row.className = 'linha';
    const title = document.createElement('span'), content = document.createElement('span'); title.textContent = label; content.textContent = value; row.append(title, content); return row;
}
async function atualizarGestao() {
    const [media, configs, confirmed, dirty, manual] = await Promise.all([db.media.toArray(), db.configuracoes.count(), obterConfiguracao('aurora_sync_confirmado_em'), obterConfiguracao('aurora_sync_dirty'), obterConfiguracao('aurora_ultimo_backup_manual')]);
    const real = media.filter(item => item.tipo !== 'diagnostico'), bytes = real.reduce((sum, item) => sum + (item.blob?.size || 0), 0);
    const date = value => value ? new Date(Number(value) || value).toLocaleString('pt-BR') : 'Ainda não registrado';
    const summary = document.getElementById('gestaoResumo'); summary.replaceChildren(
        linhaGestao('Mídias neste aparelho', String(real.length)), linhaGestao('Tamanho das mídias locais', tamanhoGestao(bytes)), linhaGestao('Configurações e textos', String(configs)), linhaGestao('Confirmação mais recente na nuvem', date(confirmed)), linhaGestao('Cópia manual mais recente preparada', date(manual)), linhaGestao('Alterações aguardando envio', dirty === '1' ? 'Sim — mantenha este aparelho guardado' : 'Não registradas')
    );
    const quota = document.getElementById('gestaoCota');
    if (window.POLONI_SERVIDOR) {
        try {
            const response = await fetch('/api/admin/cota', { cache: 'no-store' }); verificarSessaoNuvem(response);
            const data = await response.json(); if (!response.ok || data.ok !== true) throw new Error(data.error || 'Controle de cota ainda não ativado.');
            quota.replaceChildren(linhaGestao('Reserva conservadora de gravações', tamanhoGestao(data.reservedBytes) + ' / ' + tamanhoGestao(data.limits.bytes)), linhaGestao('Operações de gravação/listagem em 35 dias', data.operationsA + ' / ' + data.limits.a), linhaGestao('Operações de leitura em 35 dias', data.operationsB + ' / ' + data.limits.b));
        } catch (error) { quota.textContent = error.message; }
    } else quota.textContent = 'Sincronização pelo Supabase. Você pode baixar e conferir uma cópia completa abaixo.';
}
async function analisarDuplicatasGestao() {
    const records = (await db.media.toArray()).filter(item => item.blob?.size && item.tipo !== 'diagnostico');
    const hashes = new Map(); let total = 0, unique = 0;
    for (let index = 0; index < records.length; index++) {
        const item = records[index]; mensagemGestao(`Conferindo arquivo ${index + 1} de ${records.length}…`);
        const hash = await sha256BlobSeguro(item.blob); if (!hash) throw new Error('Este navegador não disponibilizou a conferência de integridade.');
        const key = hash + ':' + item.blob.size + ':' + (item.mimeType || item.blob.type || ''); total += item.blob.size;
        if (!hashes.has(key)) { hashes.set(key, true); unique += item.blob.size; }
    }
    mensagemGestao(`Conferidos ${records.length} registros. A deduplicação do backup pode evitar ${tamanhoGestao(total - unique)} de cópias idênticas. As lembranças e identidades continuam preservadas; nada foi apagado.`);
}
async function criarBackupVerificadoGestao() {
    const blob = await gerarBackupZipBlob({ progresso: item => mensagemGestao(item.fase === 'arquivo' ? `Preparando cópia: ${item.percentual}%` : `Conferindo mídias: ${item.atual} de ${item.total}`) });
    const result = await validarEPrepararBackupZip(await blob.arrayBuffer(), { apenasValidar: true });
    const saved = await salvarOuCompartilharArquivo(blob, `backup-poloni-verificado-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip', { respeitarCancelamento: true });
    if (saved === 'cancelado') { mensagemGestao('Compartilhamento cancelado. A data da última cópia não foi alterada.'); return; }
    if (saved === 'falhou') throw new Error('O backup foi conferido, mas o navegador não confirmou a abertura do download.');
    await salvarConfiguracao('aurora_ultimo_backup_manual', String(Date.now()), false, false);
    mensagemGestao(`Cópia conferida: ${result.manifest.medias.length} mídias, ${tamanhoGestao(blob.size)}. Confirme que o arquivo foi salvo no destino escolhido.`);
    await atualizarGestao();
}
function iniciarGestao() {
    const painel = document.getElementById('gestaoMemorias'); if (!painel || painel.dataset.iniciado) return; painel.dataset.iniciado = '1';
    document.getElementById('gestaoArquivar').hidden = !window.POLONI_SERVIDOR;
    document.getElementById('gestaoAtualizar').addEventListener('click', () => executarGestao(atualizarGestao));
    document.getElementById('gestaoDuplicatas').addEventListener('click', () => executarGestao(analisarDuplicatasGestao));
    document.getElementById('gestaoBaixarBackup').addEventListener('click', () => executarGestao(criarBackupVerificadoGestao));
    const input = document.getElementById('gestaoArquivoBackup');
    document.getElementById('gestaoConferirBackup').addEventListener('click', () => {
        if (gestaoOcupada || window.__auroraSuprimirSyncDiagnostico) { mensagemGestao('Aguarde a verificação em andamento terminar.'); return; }
        input.value = ''; input.click();
    });
    input.addEventListener('change', () => executarGestao(async () => {
        try { const file = input.files?.[0]; if (!file) return; if (file.size > POLONI_BACKUP_LIMITES.arquivo) throw new Error('O arquivo ultrapassa o limite de leitura segura de 1 GB. Nada foi importado.'); mensagemGestao('Conferindo a cópia, sem importar ou alterar este aparelho…');
            const result = await validarEPrepararBackupZip(await file.arrayBuffer(), { apenasValidar: true });
            mensagemGestao(`Arquivo válido: ${result.manifest.medias.length} mídias e ${Object.keys(result.manifest.configuracoes || {}).length} configurações. Nenhum dado foi importado.`);
        } finally { input.value = ''; }
    }));
    document.getElementById('gestaoArquivar').addEventListener('click', () => executarGestao(async () => {
        if (!window.POLONI_SERVIDOR) throw new Error('A cópia independente no Cloudflare será ativada depois da migração.');
        const response = await fetch('/api/admin/arquivar', { method: 'POST' }); verificarSessaoNuvem(response); await conferirLimiteNuvem(response);
        const result = await response.json(); if (!response.ok || !result.ok) throw new Error(result.error || 'A cópia não pôde ser confirmada.');
        mensagemGestao(result.reutilizado ? 'A cópia independente existente já corresponde às memórias atuais.' : 'Cópia independente criada e conferida.'); await atualizarGestao();
    }));
    lerPreferenciasSite().then(prefs => {
        document.getElementById('gestaoLembreteDias').value = String(prefs.lembreteBackupDias);
        document.getElementById('gestaoEconomiaDados').checked = prefs.economiaDados;
        document.getElementById('gestaoMenosEfeitos').checked = prefs.reduzirMovimento;
    }).catch(error => mensagemGestao(error.message, true));
    document.getElementById('gestaoPreferencias').addEventListener('submit', event => {
        event.preventDefault(); executarGestao(async () => {
            const prefs = normalizarPreferenciasSite({ lembreteBackupDias: Number(document.getElementById('gestaoLembreteDias').value), economiaDados: document.getElementById('gestaoEconomiaDados').checked, reduzirMovimento: document.getElementById('gestaoMenosEfeitos').checked });
            if (!await salvarConfiguracao(POLONI_CHAVE_PREFERENCIAS, JSON.stringify(prefs), true)) throw new Error('Não foi possível guardar as preferências.');
            aplicarPreferenciasSite(prefs); mensagemGestao('Preferências guardadas neste aparelho. O envio à nuvem foi solicitado.');
        });
    });
    atualizarGestao().catch(error => mensagemGestao(error.message, true));
    document.addEventListener('poloni:diagnostico-concluido', () => { if (!gestaoOcupada) atualizarGestao().catch(() => {}); });
}
if (typeof document !== 'undefined') document.addEventListener('poloni:painel-liberado', iniciarGestao);
