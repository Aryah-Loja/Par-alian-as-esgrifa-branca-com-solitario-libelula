/* Preferências de apresentação. Nenhuma delas altera senhas ou cotas do servidor. */
const POLONI_CHAVE_PREFERENCIAS = 'aurora_preferencias_site';
function normalizarPreferenciasSite(value = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) value = {};
    return { versao: 1, lembreteBackupDias: [7, 14, 30].includes(Number(value.lembreteBackupDias)) ? Number(value.lembreteBackupDias) : 14, economiaDados: value.economiaDados !== false, reduzirMovimento: value.reduzirMovimento === true };
}
async function lerPreferenciasSite() {
    let raw = null;
    if (typeof obterConfiguracao === 'function') raw = await obterConfiguracao(POLONI_CHAVE_PREFERENCIAS);
    else { try { raw = localStorage.getItem(POLONI_CHAVE_PREFERENCIAS); } catch (_) {} }
    try { return normalizarPreferenciasSite(JSON.parse(raw || '{}')); } catch (_) { return normalizarPreferenciasSite(); }
}
function aplicarPreferenciasSite(value) {
    const prefs = normalizarPreferenciasSite(value);
    if (typeof window === 'undefined') return;
    window.POLONI_ECONOMIA_DADOS = prefs.economiaDados;
    document.documentElement.classList.toggle('poloni-menos-efeitos', prefs.reduzirMovimento);
    if (prefs.economiaDados) for (const video of document.querySelectorAll('.galeria-item video')) { const carregando = video.hasAttribute('src'); video.pause(); video.removeAttribute('src'); video.preload = 'none'; if (carregando) video.load(); }
}
if (typeof document !== 'undefined') {
    try { aplicarPreferenciasSite(JSON.parse(localStorage.getItem(POLONI_CHAVE_PREFERENCIAS) || '{}')); } catch (_) { aplicarPreferenciasSite({}); }
    document.addEventListener('DOMContentLoaded', () => lerPreferenciasSite().then(aplicarPreferenciasSite).catch(() => {}));
    window.addEventListener('poloni:nuvem-atualizada', () => lerPreferenciasSite().then(aplicarPreferenciasSite).catch(() => {}));
}
if (typeof module !== 'undefined' && module.exports) module.exports = { normalizarPreferenciasSite };
