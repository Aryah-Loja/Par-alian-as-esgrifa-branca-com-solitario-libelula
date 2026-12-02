/**
 * DESKTOP-BLOCK.JS — Bloqueia o uso em computadores.
 * Detecta se o dispositivo é celular e, se não for, mostra uma tela com
 * QR Code para abrir no celular.
 *
 * Dois sinais, e OU BASTA UM pra considerar celular:
 * 1) O user agent contém o nome de um SO/navegador mobile conhecido —
 *    funciona mesmo se o navegador estiver em "modo desktop" (o Chrome/
 *    Samsung Internet tem essa opção, e ela muda a largura reportada pra
 *    ~980px, o que engana o sinal 2 abaixo) ou for um navegador embutido
 *    (como o do app do Google, do Instagram, etc.) que às vezes responde
 *    diferente às media queries do sinal 2.
 * 2) Sem hover + ponteiro grosso + tela pequena (o sinal original,
 *    mantido como reforço pra SOs/navegadores futuros que não apareçam
 *    no sinal 1).
 */
function ehDispositivoMovel() {
    const uaIndicaMobile = /android|iphone|ipod|ipad|windows phone|silk|mobile|opera mini|iemobile/i.test(navigator.userAgent || '');
    if (uaIndicaMobile) return true;

    const semHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
    const ponteiroGrosso = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const larguraRazoavel = Math.min(window.innerWidth, window.innerHeight) <= 600;
    return semHover && ponteiroGrosso && larguraRazoavel;
}

// Bypass para testes no desktop: digitar a sequência abaixo em qualquer
// lugar da página libera (ou bloqueia de novo) o site neste navegador.
const CHAVE_BYPASS_DESKTOP = 'aurora_bypass_desktop_teste';
const SEQUENCIA_BYPASS_DESKTOP = 'abrirauroradesktop'; // digite isso (rápido, tudo minúsculo) pra liberar o desktop

function bypassDesktopAtivo() {
    try { return localStorage.getItem(CHAVE_BYPASS_DESKTOP) === '1'; } catch (e) { return false; }
}

function iniciarEscutaBypassDesktop() {
    if (window.__aurora_escutandoBypassDesktop) return; // evita registrar o listener duas vezes
    window.__aurora_escutandoBypassDesktop = true;

    let buffer = '';
    document.addEventListener('keydown', (evt) => {
        if (evt.key.length !== 1) return; // ignora Shift, Enter, setas etc.
        buffer = (buffer + evt.key.toLowerCase()).slice(-SEQUENCIA_BYPASS_DESKTOP.length);
        if (buffer === SEQUENCIA_BYPASS_DESKTOP) {
            try {
                // Alterna: se já estava liberado, digitar de novo BLOQUEIA de novo (útil pra não deixar destravado num PC compartilhado).
                localStorage.setItem(CHAVE_BYPASS_DESKTOP, bypassDesktopAtivo() ? '0' : '1');
            } catch (e) { /* ignora se o storage estiver bloqueado */ }
            location.reload();
        }
    });
}

function iniciarBloqueioDesktop() { /* Acesso liberado em computadores e celulares. */ }
