const assert = require('node:assert/strict');
const { normalizarBuscaMemoria, chaveFavoritoMemoria, aniversarioMemoria } = require('../js/acervo.js');
assert.equal(normalizarBuscaMemoria('Orlândia: NÓS'), 'orlandia: nos');
assert.notEqual(chaveFavoritoMemoria('a/b'), chaveFavoritoMemoria('a:b'));
assert(aniversarioMemoria('2026-10-02', new Date('2026-12-02T13:00:00')));
assert(aniversarioMemoria('2025-12-02', new Date('2026-12-02T13:00:00')));
assert(!aniversarioMemoria('2027-12-02', new Date('2026-12-02T13:00:00')));
assert(!aniversarioMemoria('2026-12-02', new Date('2026-12-02T13:00:00')));
assert(!aniversarioMemoria('2026-02-30', new Date('2026-12-02T13:00:00')));
console.log('OK busca sem acentos, chaves estáveis e lembranças por data sem antecipar datas futuras');

// Executa o índice real com dados válidos, legados, excluídos e corrompidos.
const vm = require('node:vm'), fs = require('node:fs');
const preferences = new Map();
const context = {
    window: { dispatchEvent() {} }, Event, console,
    db: { configuracoes: { toArray: async () => [
        { chave: 'aurora_mesversario_item:valida', valor: JSON.stringify({ titulo: 'Carta válida', texto: 'Palavras guardadas', data: '2026-12-02' }) },
        { chave: 'aurora_mesversario_item:invalida', valor: '{quebrado' },
        { chave: 'aurora_mesversario_item:excluida', valor: JSON.stringify({ texto: 'Não mostrar', excluidoEm: 1 }) },
        { chave: 'aurora_recado_item:recado', valor: JSON.stringify({ texto: 'Mensagem preservada', enviadoEm: '2026-12-02T12:00:00Z' }) }
    ] } },
    obterMensagensMural: async () => [{ id: 'legado', texto: 'Texto antigo', data: '2026-01-02' }, { id: 'excluido', texto: 'Removido', excluidoEm: 1 }],
    galeriaCarregarManifesto: async () => [{ numero: 101, tipo: 'video' }],
    obterConfiguracao: async key => preferences.get(key),
    salvarConfiguracao: async (key, value) => { preferences.set(key, value); return true; }
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(require.resolve('../js/acervo.js'), 'utf8'), context);
(async () => {
    const index = await context.montarIndiceMemorias();
    assert.equal(index.length, 4);
    assert(index.some(item => item.tipo === 'Mural' && item.texto === 'Texto antigo'));
    assert(index.some(item => item.tipo === 'Recado' && item.alvo === 'recadoHistoricoWrap'));
    assert(index.some(item => item.tipo === 'Vídeo' && item.numero === 101));
    const key = chaveFavoritoMemoria('galeria:101'); preferences.set(key, '{corrompido');
    await context.alternarFavoritoMemoria('galeria:101'); assert.equal(JSON.parse(preferences.get(key)).ativo, true);
    await context.alternarFavoritoMemoria('galeria:101'); assert.equal(JSON.parse(preferences.get(key)).ativo, false);
    console.log('OK índice inclui mural legado, pula registros inválidos/excluídos e recupera preferência corrompida');
})().catch(error => { console.error(error); process.exitCode = 1; });
