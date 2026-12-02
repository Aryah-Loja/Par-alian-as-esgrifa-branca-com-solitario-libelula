/* Leitura limitada: confere o diretório ZIP antes de descomprimir qualquer conteúdo. */
const POLONI_BACKUP_LIMITES = Object.freeze({ arquivo: 1024 ** 3, total: 2 * 1024 ** 3, item: 512 * 1024 ** 2, manifesto: 16 * 1024 ** 2, entradas: 10000 });
const POLONI_CRC_TABELA = Uint32Array.from({ length: 256 }, (_, index) => { let value = index; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1; return value >>> 0; });
async function inspecionarZipSeguro(input) {
    const size = input?.size ?? input?.byteLength;
    if (!Number.isSafeInteger(size) || size > POLONI_BACKUP_LIMITES.arquivo) throw new Error('Backup maior que o limite de leitura segura de 1 GB. O arquivo original não foi alterado.');
    const bytes = input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let position = bytes.length - 22; position >= Math.max(0, bytes.length - 65557); position--) {
        if (view.getUint32(position, true) === 0x06054b50 && position + 22 + view.getUint16(position + 20, true) === bytes.length) { end = position; break; }
    }
    if (end < 0) throw new Error('Backup ZIP inválido ou incompleto.');
    const count = view.getUint16(end + 10, true), length = view.getUint32(end + 12, true), start = view.getUint32(end + 16, true);
    if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || view.getUint16(end + 8, true) !== count || count === 65535 || count > POLONI_BACKUP_LIMITES.entradas || start === 0xffffffff || start + length > end) throw new Error('Backup ZIP incompatível ou acima dos limites de leitura segura.');
    const entries = new Map(); let position = start, total = 0;
    for (let index = 0; index < count; index++) {
        if (position + 46 > start + length || view.getUint32(position, true) !== 0x02014b50) throw new Error('Diretório do backup ZIP inválido.');
        const flags = view.getUint16(position + 8, true), method = view.getUint16(position + 10, true);
        const crc = view.getUint32(position + 16, true), compressed = view.getUint32(position + 20, true), uncompressed = view.getUint32(position + 24, true);
        const nameLength = view.getUint16(position + 28, true), extra = view.getUint16(position + 30, true), comment = view.getUint16(position + 32, true), local = view.getUint32(position + 42, true);
        const next = position + 46 + nameLength + extra + comment;
        if (next > start + length || flags & 0x41 || ![0, 8].includes(method) || local + 30 > start || view.getUint32(local, true) !== 0x04034b50) throw new Error('Entrada do backup ZIP inválida ou criptografada.');
        const name = new TextDecoder().decode(bytes.subarray(position + 46, position + 46 + nameLength));
        if (!name || name.startsWith('/') || /[\\\x00-\x1f]/.test(name) || name.split('/').some(part => part === '.' || part === '..') || entries.has(name)) throw new Error('Backup contém caminhos inválidos ou arquivos duplicados.');
        const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        if (dataStart + compressed > start || compressed === 0xffffffff || uncompressed > POLONI_BACKUP_LIMITES.item || name === 'manifest.json' && uncompressed > POLONI_BACKUP_LIMITES.manifesto) throw new Error('Arquivo do backup acima do limite ou com tamanho inconsistente.');
        total += uncompressed; if (total > POLONI_BACKUP_LIMITES.total) throw new Error('Backup descompactado acima do limite seguro de 2 GB.');
        entries.set(name, { size: uncompressed, crc, directory: name.endsWith('/') }); position = next;
    }
    if (position !== start + length || !entries.has('manifest.json')) throw new Error('Manifesto do backup ausente ou diretório inconsistente.');
    return { bytes, entries };
}
function lerEntradaZipSegura(zip, info, name, guardar = true) {
    const expected = info.entries.get(name), file = zip.file(name);
    if (!expected || !file) return Promise.reject(new Error('Arquivo ausente no backup: ' + name));
    return new Promise((resolve, reject) => {
        const chunks = []; let length = 0, crc = 0xffffffff, finished = false;
        const stream = file.internalStream('uint8array');
        const fail = message => { if (finished) return; finished = true; stream.pause(); chunks.length = 0; reject(new Error(message)); };
        stream.on('data', chunk => {
            if (finished) return;
            length += chunk.byteLength;
            if (length > expected.size || length > POLONI_BACKUP_LIMITES.item) { fail('Conteúdo descompactado excede o tamanho declarado no backup.'); return; }
            for (const byte of chunk) crc = POLONI_CRC_TABELA[(crc ^ byte) & 255] ^ crc >>> 8;
            if (guardar) chunks.push(chunk);
        });
        stream.on('error', error => fail('Backup corrompido: ' + error.message));
        stream.on('end', () => {
            if (finished) return;
            if (length !== expected.size || (crc ^ 0xffffffff) >>> 0 !== expected.crc) { fail('Backup corrompido: tamanho ou CRC divergente.'); return; }
            finished = true; resolve(guardar ? new Blob(chunks) : null);
        });
        stream.resume();
    });
}
if (typeof module !== 'undefined' && module.exports) module.exports = { inspecionarZipSeguro, lerEntradaZipSegura, POLONI_BACKUP_LIMITES };
