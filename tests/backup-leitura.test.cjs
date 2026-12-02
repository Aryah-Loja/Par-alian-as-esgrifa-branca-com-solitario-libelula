const assert = require('node:assert/strict');
const JSZip = require('../vendor/jszip-3.10.1.min.js');
const { validarEPrepararBackupZip } = require('../js/export.js');
const { inspecionarZipSeguro } = require('../js/backup-leitura.js');
const validate = bytes => validarEPrepararBackupZip(bytes, { leitorZip: JSZip });
const manifest = () => ({ formato: 'poloni-backup', versao: 4, configuracoes: {}, medias: [{ id: 'foto', tipo: 'lembranca', arquivo: 'foto.jpg', mimeType: 'image/jpeg', tamanho: 4 }] });
async function make(m = manifest(), extra) {
 const zip = new JSZip(); zip.file('manifest.json', JSON.stringify(m)); zip.file('media/foto.jpg', Uint8Array.of(1, 2, 3, 4));
 if (extra) extra(zip);
 return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}
function central(bytes, name) {
 for (let i = 0; i < bytes.length - 46; i++) if (bytes.readUInt32LE(i) === 0x02014b50 && bytes.toString('utf8', i + 46, i + 46 + bytes.readUInt16LE(i + 28)) === name) return i;
 throw Error('Entrada não encontrada no teste');
}
(async () => {
 const valid = await make(); const parsed = await validate(valid); assert.equal(parsed.registros[0].blob.type, 'image/jpeg'); assert.equal(parsed.registros[0].blob.size, 4);
 assert.equal((await validarEPrepararBackupZip(valid, { leitorZip: JSZip, apenasValidar: true })).registros.length, 0);
 const duplicate = manifest(); duplicate.medias.push({ ...duplicate.medias[0] }); await assert.rejects(() => make(duplicate).then(validate), /mesma identidade/);
 const unsupported = manifest(); unsupported.versao = 999; await assert.rejects(() => make(unsupported).then(validate), /manifesto incompatível/);
 const keys = manifest(); keys.configuracoes = JSON.parse('{"__proto__":{"x":1}}'); await assert.rejects(() => make(keys).then(validate), /configurações incompatíveis/);
 const oversized = Buffer.from(valid); oversized.writeUInt32LE(0x7fffffff, central(oversized, 'manifest.json') + 24); await assert.rejects(() => validate(oversized), /limite/);
 const bomb = await make(manifest(), zip => zip.file('inflado.txt', 'x'.repeat(1024 * 1024))); bomb.writeUInt32LE(1, central(bomb, 'inflado.txt') + 24); await assert.rejects(() => validate(bomb), /excede|size mismatch|corrompido/);
 const crc = Buffer.from(valid); crc.writeUInt32LE(0, central(crc, 'media/foto.jpg') + 16); await assert.rejects(() => validate(crc), /CRC/);
 const traversal = await make(manifest(), zip => zip.file('../fora.txt', 'x')); await assert.rejects(() => validate(traversal), /caminhos inválidos/);
 const filenames = await make(manifest(), zip => { zip.file('a.txt', 'x'); zip.file('b.txt', 'y'); }); const pos = central(filenames, 'b.txt'); filenames.write('a.txt', pos + 46); await assert.rejects(() => inspecionarZipSeguro(filenames), /arquivos duplicados/);
 await assert.rejects(() => validate(valid.subarray(0, -5)), /incompleto/);
 console.log('OK ZIP limitado antes da descompressão, CRC, arquivos duplicados, caminhos, identidades e verificação sem importação');
})().catch(error => { console.error(error); process.exitCode = 1; });
