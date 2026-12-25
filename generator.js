'use strict';
const $ = (id) => document.getElementById(id);
const phone = $('phoneInput');
const baseInput = $('baseUrlInput');
const poster = $('sticker');
const onSite = ['http:', 'https:'].includes(location.protocol);
const defaultUrl = onSite ? new URL('call.html', location.href).href : '';
let offline,
    qr,
    revision = 0;

function compactPhone(value) {
    return value
        .normalize('NFKC')
        .trim()
        .replace(/[\s\-‐‑–—()]/g, '');
}

function groupPhone(digits) {
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function phoneNumber() {
    const match = /^(?:\+86|0086|86)?(1[3-9]\d{9})$/.exec(compactPhone(phone.value));
    return match ? match[1] : '';
}

function formatPhoneInput() {
    const raw = compactPhone(phone.value);
    // Strip a pasted country code only when we have a complete phone number.
    // Keep invalid input intact rather than silently truncating it.
    const digits = phoneNumber() || raw;
    if (!/^\d*$/.test(digits)) return;
    const formatted = groupPhone(digits);
    if (phone.value === formatted) return;

    const beforeCaret = compactPhone(phone.value.slice(0, phone.selectionStart));
    const position = Math.max(0, beforeCaret.length - (raw.length - digits.length));
    const caret = groupPhone(digits.slice(0, position)).length;
    phone.value = formatted;
    phone.setSelectionRange(caret, caret);
}

// Delete the adjacent digit along with its separator, so the caret never gets stuck.
phone.addEventListener('beforeinput', (event) => {
    const pos = phone.selectionStart;
    if (event.isComposing || pos !== phone.selectionEnd) return;
    if (event.inputType === 'deleteContentBackward' && phone.value[pos - 1] === ' ') {
        phone.setSelectionRange(Math.max(0, pos - 2), pos);
    } else if (event.inputType === 'deleteContentForward' && phone.value[pos] === ' ') {
        phone.setSelectionRange(pos, pos + 2);
    }
});
phone.addEventListener('input', (event) => {
    if (!event.isComposing) formatPhoneInput();
});
phone.addEventListener('compositionend', formatPhoneInput);

function landingPage() {
    const raw = baseInput.value.trim() || defaultUrl;
    if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\]/.test(raw)) return null;
    let url;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (!url.hostname || url.hostname.includes('%') || url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    return url;
}

// Keep the v1 wire format so already deployed call.html pages still work.
const KEY = [0x4f, 0xa1, 0x3c, 0x78, 0xd2, 0x05, 0xb9, 0x6e, 0x31, 0xac, 0x57];
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function encodeB62(bytes) {
    // Treat bytes as big-endian integer, convert to base62
    let n = BigInt(
        '0x' +
            Array.from(bytes)
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('')
    );
    let s = '';
    const base = 62n;
    while (n > 0n) {
        s = B62[Number(n % base)] + s;
        n /= base;
    }
    return s || '0';
}

function encodeLegacyPhone(phone) {
    const digits = phone.replace(/\D/g, '');
    const bytes = digits.split('').map((c, i) => c.charCodeAt(0) ^ KEY[i % KEY.length]);
    return encodeB62(bytes);
}

// A scanner decides which actions to offer. Offline codes cannot run page
// scripts or detect which app will read the printed sticker.
const offlineFormats = {
    text: {
        hint: '微信扫一扫建议选此项。码里只有 11 位数字，方便复制或手动拨号。',
        encode: (number) => number,
    },
    tel: {
        hint: '微信扫一扫可能只显示 tel:+86… 文本。请用手机自带相机试扫，或改选纯文本号码。',
        encode: (number) => 'tel:+86' + number,
    },
};

function updateHints() {
    const check = $('usePlate').checked;
    $('plateGroup').hidden = !check;
    const mode = $('generator').elements.mode.value;
    const hint = offlineFormats[mode].hint;
    if ($('hint').textContent !== hint) $('hint').textContent = hint;
    updateScanNote(offline && mode === 'tel');
    $('noticeText').textContent = offline
        ? '任何拿到二维码或照片的人都能读取完整号码。离线码无法验证车牌或远程停用。'
        : check
          ? '车牌后四位只用于现场核对。车牌是公开信息，验证后拨号者仍能看到号码。'
          : '贴纸和联系页不直接展示手机号。链接中含可还原的号码，拨号时仍能看到真实号码。';
}

function clearResult() {
    // Also invalidate a pending plate check if the user changes the form.
    revision++;
    $('generateBtn').disabled = false;
    $('generateBtn').querySelector('span').textContent = '生成二维码';
    $('error').textContent = '';
    $('pdfError').textContent = $('dialogPdfError').textContent = '';
    $('clear').disabled = !phone.value;
    $('exports').hidden = $('linkDetails').hidden = true;
    $('linkDetails').open = false;
    $('displayUrl').textContent = '';
    document.body.classList.remove('ready');
    if (qr) {
        qr = null;
        refreshDesign();
    }
}

function switchMode() {
    offline = location.hash === '#offline' || (!onSite && location.hash !== '#web');
    $('webLink').removeAttribute('aria-current');
    $('offlineLink').removeAttribute('aria-current');
    $(offline ? 'offlineLink' : 'webLink').setAttribute('aria-current', 'page');
    $('webOptions').hidden = $('webOptions').disabled = offline;
    $('offlineOptions').hidden = $('offlineOptions').disabled = !offline;
    $('intro').textContent = offline
        ? '号码写在二维码里，读取时无需访问本站。'
        : '扫码联网打开联系页，点击按钮联系车主。';
    $('footnote').textContent = offline
        ? '请用支持离线识别的相机或扫码器。读取号码无需联网，实际拨打仍需可用的通话服务。'
        : '二维码在本机生成。请保持联系页地址长期可用，张贴前用手机试扫。';
    clearResult();
    updateHints();
}

function invalid(message, input) {
    $('error').textContent = message;
    if (input) input.focus();
}

async function generate(event) {
    event.preventDefault();
    clearResult();
    const attempt = revision;
    const n = phoneNumber();
    if (!n) return invalid('请输入正确的 11 位中国大陆手机号。', phone);
    phone.value = groupPhone(n);

    let payload;
    if (offline) {
        payload = offlineFormats[$('generator').elements.mode.value].encode(n);
    } else {
        const url = landingPage();
        if (!url) return invalid('请填写有效的 HTTP 或 HTTPS 联系页地址。', baseInput);
        if ($('usePlate').checked) {
            if (typeof PlateContact === 'undefined' || !window.crypto?.subtle)
                return invalid('无法使用车牌验证，请用支持 Web Crypto 的浏览器通过 HTTPS 打开。');
            if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
                return invalid('车牌验证需要使用 HTTPS 联系页。', baseInput);
            const suffix = PlateContact.normalize($('plate').value);
            if (!suffix) return invalid('请输入车牌后四位，包括英文字母和数字。', $('plate'));
            $('plate').value = suffix;
            $('generateBtn').disabled = true;
            $('generateBtn').querySelector('span').textContent = '正在生成…';
            try {
                url.hash = await PlateContact.seal(n, suffix);
            } catch {
                if (attempt === revision) {
                    clearResult();
                    invalid('车牌验证暂不可用，请更换浏览器后重试。');
                }
                return;
            }
            if (attempt !== revision) return;
            $('generateBtn').disabled = false;
            $('generateBtn').querySelector('span').textContent = '生成二维码';
        } else {
            url.searchParams.set('p', encodeLegacyPhone(n));
        }
        payload = url.href;
    }
    if (typeof QRCode === 'undefined') return invalid('二维码组件未加载，请确认文件完整后重新打开。');
    try {
        qr = makeMatrix(payload);
        refreshDesign();
    } catch {
        clearResult();
        return invalid('二维码生成失败，请缩短联系页地址后重试。');
    }

    $('displayUrl').textContent = offline ? '' : payload;
    $('linkDetails').hidden = offline;
    $('exports').hidden = false;
    document.body.classList.add('ready');
    if (window.matchMedia('(max-width: 770px)').matches) {
        $('result').scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
    }
}

function download(file, filename) {
    const href = file instanceof Blob ? URL.createObjectURL(file) : file;
    const link = document.createElement('a');
    link.download = filename;
    link.href = href;
    const parent = $('editor').open ? $('editor') : document.body;
    parent.appendChild(link);
    link.click();
    link.remove();
    if (file instanceof Blob) setTimeout(() => URL.revokeObjectURL(href), 30000);
}

function save(onlyQR) {
    if (!qr) return;
    const type = offline ? $('generator').elements.mode.value : 'web';
    download(
        (onlyQR ? codeOnly(qr) : poster).toDataURL('image/png'),
        'ParkingQR-' + type + (onlyQR ? '-QR' : '-sticker') + '.png'
    );
}

async function savePdf() {
    if (!qr || $('savePdf').disabled) return;
    const source = qr;
    const type = offline ? $('generator').elements.mode.value : 'web';
    $('savePdf').disabled = $('dialogPdf').disabled = true;
    $('pdfError').textContent = $('dialogPdfError').textContent = '';
    try {
        // Flush any edits still waiting for the next animation frame.
        const layout = refreshDesign();
        const pdf = await makePrintPdf($('printImage'), layout);
        if (source !== qr) return;
        const paper = layout.label ? layout.pageWidth + 'x' + layout.pageHeight + 'mm' : 'A4';
        download(pdf, 'ParkingQR-' + type + '-' + paper + (layout.onlyQR ? '-QR' : '-sticker') + '.pdf');
    } catch {
        if (source !== qr) return;
        const error = $($('editor').open ? 'dialogPdfError' : 'pdfError');
        error.textContent = 'PDF 保存失败，请重试或在系统打印窗口中另存为 PDF。';
    } finally {
        $('savePdf').disabled = $('dialogPdf').disabled = false;
    }
}

// Bundle only pristine, same-origin static files. Never serialize the live form,
// which might already contain a phone number, plate, or generated sticker.
async function downloadApp() {
    const button = $('downloadApp');
    button.disabled = true;
    try {
        async function source(path) {
            const response = await fetch(path, { mode: 'same-origin' });
            if (!response.ok) throw new Error('静态文件不可用');
            return response.text();
        }
        const doc = new DOMParser().parseFromString(await source('index.html'), 'text/html');
        const sheet = doc.querySelector('link[rel=stylesheet]');
        const style = doc.createElement('style');
        style.textContent = await source(sheet.getAttribute('href'));
        sheet.replaceWith(style);
        await Promise.all(
            Array.from(doc.querySelectorAll('script[src]'), async (tag) => {
                tag.textContent = await source(tag.getAttribute('src'));
                tag.removeAttribute('src');
            })
        );
        doc.querySelector('meta[http-equiv]').content =
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
        const html = new Blob(['<!doctype html>\n', doc.documentElement.outerHTML], {
            type: 'text/html;charset=utf-8',
        });
        download(html, 'ParkingQR-Offline.html');
    } catch {
        invalid('下载未完成，请联网后再试。');
    } finally {
        button.disabled = false;
    }
}

if (onSite) baseInput.placeholder = new URL(defaultUrl).pathname;
$('urlHint').textContent = onSite
    ? '留空使用本站的 call.html，也可填入自建地址。'
    : '从本地生成网页码时，请填写已部署的 call.html 地址。';
$('downloadApp').hidden = !onSite;
$('downloadApp').onclick = downloadApp;
$('generator').onsubmit = generate;
$('generator').oninput = () => {
    clearResult();
    updateHints();
};
$('clear').onclick = () => {
    phone.value = '';
    clearResult();
    phone.focus();
};
$('downloadBtn').onclick = () => save(false);
$('savePdf').onclick = $('dialogPdf').onclick = savePdf;
$('qrOnly').onclick = () => save(true);

window.addEventListener('hashchange', switchMode);
window.addEventListener('pagehide', () => {
    $('generator').reset();
    clearResult();
});
window.addEventListener('pageshow', switchMode);
initPrinting();
refreshDesign();
switchMode();
