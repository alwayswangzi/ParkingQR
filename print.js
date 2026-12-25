'use strict';

const messages = [
    ['临时停车', '扫码联系车主', '感谢理解，我会尽快挪车'],
    ['临时停靠', '需要挪车请扫码', '如有不便，敬请谅解'],
    ['即停即走', '扫码通知挪车', '我就在附近，接到电话马上来'],
    ['接送家人', '如需挪车请扫码', '给您添麻烦了，谢谢理解'],
    ['装卸货物', '扫码联系司机', '正在搬运，请稍等片刻'],
    ['临时停车', '扫码拨打电话', '如未接听，烦请再拨一次'],
    ['请多关照', '有事请扫码', '谢谢您的耐心与提醒'],
    ['临时停车', '扫码挪车', '谢谢配合'],
];
const textFields = ['topText', 'mainText', 'noteText'];

// Guide the person scanning the sticker, without replacing a custom message
// or a different template the owner has chosen.
function updateScanNote(useCamera) {
    const note = useCamera ? '请用手机自带相机' : $('noteText').defaultValue;
    if (messages[0][2] === note) return;
    messages[0][2] = note;
    if ($('preset').value === '0') {
        $('noteText').value = note;
        refreshDesign();
    }
}

// Only persist layout preferences. Never serialize the form or a QR payload.
const printPreferenceKey = 'ParkingQR.print.v1';
const printSelects = ['medium', 'labelSize', 'printContent'];

function savePrintPreferences() {
    const prefs = {
        frame: document.querySelector('input[name=frame]:checked').value,
        width: Number($('size').value),
        qrScale: Number($('qrScale').value),
    };
    for (const id of printSelects) prefs[id] = $(id).value;
    try {
        localStorage.setItem(printPreferenceKey, JSON.stringify(prefs));
    } catch {
        // Private browsing and file URLs may only support in-memory changes.
    }
}

function restorePrintPreferences() {
    let prefs;
    try {
        prefs = JSON.parse(localStorage.getItem(printPreferenceKey));
    } catch {
        return;
    }
    if (!prefs || typeof prefs !== 'object') return;
    for (const radio of document.querySelectorAll('input[name=frame]')) {
        if (radio.value === prefs.frame) radio.checked = true;
    }
    for (const id of printSelects) {
        if (Array.from($(id).options).some((option) => option.value === prefs[id])) $(id).value = prefs[id];
    }
    for (const [id, value] of [
        ['size', prefs.width],
        ['qrScale', prefs.qrScale],
    ]) {
        const range = $(id);
        if (Number.isInteger(value) && value >= Number(range.min) && value <= Number(range.max)) {
            range.value = value;
        }
    }
    $('widthMM').value = $('size').value;
}

function printOptions() {
    const medium = $('medium').value;
    const label = medium === 'label';
    const onlyQR = !label && $('printContent').value === 'code';
    const size = Number($('size').value);
    const [width, height] = label ? $('labelSize').value.split('x').map(Number) : [size, size * 1.2];
    const [top, title, note] = textFields.map((id) => $(id).value.trim());
    return {
        label,
        onlyQR,
        scale: Number($('qrScale').value) / 100,
        width,
        height,
        top,
        title,
        note,
        mono: medium !== 'color',
        style: document.querySelector('input[name=frame]:checked').value,
        pageWidth: label ? width : 210,
        pageHeight: label ? height : 297,
    };
}

function dimensions(w, h) {
    return Number(w.toFixed(1)) + ' × ' + Number(h.toFixed(1)) + ' mm';
}

function refreshDesign() {
    const opt = printOptions();
    const { width, height, onlyQR, label, pageWidth, pageHeight } = opt;
    const codeSize = drawSticker(poster, qr, opt);
    poster.style.width = 'min(100%, ' + Math.min(324, (425 * width) / height) + 'px)';
    const printHeight = onlyQR ? width : height;
    const media = $('medium').selectedOptions[0].textContent;
    const description = dimensions(width, printHeight);
    const paper = label ? '标签纸 · ' + (width > height ? '横版' : '竖版') : media;
    const item = label ? '满幅尺寸' : onlyQR ? '二维码尺寸' : '贴纸尺寸';
    $('paperType').textContent = paper;
    $('sizeLabel').textContent = item;
    $('sizeHint').textContent = description;
    const dense = qr && (onlyQR ? width : codeSize) / (qr.getModuleCount() + 8) < 0.35;
    for (const warning of [$('sizeWarning'), $('printWarning')]) {
        warning.hidden = !dense;
        warning.textContent = dense ? '二维码较密，建议放大尺寸或选择更大的标签，打印后请试扫。' : '';
    }
    $('widthLabel').textContent = onlyQR ? '二维码边长' : '贴纸宽度';
    $('dimensions').textContent = onlyQR
        ? '含四周白边，居中打印。'
        : '完整贴纸 ' + description + '，居中打印。';
    $('qrSettings').hidden = onlyQR;
    $('scaleReadout').textContent = $('qrScale').value + '% · ' + codeSize.toFixed(1) + ' mm';
    for (const id of ['size', 'qrScale']) {
        const control = $(id);
        const prefix = id === 'size' ? 'size' : 'qr';
        $(prefix + 'Down').disabled = control.value === control.min;
        $(prefix + 'Up').disabled = control.value === control.max;
    }
    $('labelSettings').hidden = !label;
    $('a4Settings').hidden = label;
    $('dialogPrint').hidden = !qr;
    $('dialogPrint').textContent = $('paperSettings').hidden ? '打印设置' : '开始打印';
    const printCanvas = $('printImage');
    if (qr) {
        const image = onlyQR ? codeOnly(qr, Math.max(1440, width * 12)) : poster;
        printCanvas.width = image.width;
        printCanvas.height = image.height;
        printCanvas.getContext('2d').drawImage(image, 0, 0);
    } else {
        printCanvas.width = printCanvas.height = 1;
    }
    // Physical sizes go directly to the browser's print engine. Screen pixels
    // and the size of the preview must not influence the size of a printout.
    $('pageRule').textContent = `
        @page {size: ${pageWidth}mm ${pageHeight}mm; margin: 0}
        @media print {
            #printImage {width:${width}mm; height:${printHeight}mm;
                left:${(pageWidth - width) / 2}mm;top:${(pageHeight - printHeight) / 2}mm}
        }`;

    if (!$('editor').open) return;
    const showPage = !$('paperSettings').hidden;
    const proof = $('proof');
    const zoom = showPage
        ? Math.min(900 / pageWidth, 1100 / pageHeight)
        : Math.min(900 / width, 1100 / height);
    proof.width = Math.round((showPage ? pageWidth : width) * zoom);
    proof.height = Math.round((showPage ? pageHeight : height) * zoom);
    const pen = proof.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, proof.width, proof.height);
    const h = zoom * (showPage ? printHeight : height),
        w = zoom * width;
    if (showPage && onlyQR && !qr) placeholder(pen, (proof.width - w) / 2, (proof.height - h) / 2, w);
    else
        pen.drawImage(
            showPage && qr ? printCanvas : poster,
            (proof.width - w) / 2,
            (proof.height - h) / 2,
            w,
            h
        );
    $('proofInfo').textContent = label ? paper + ' · 黑白' : paper + ' · 210 × 297 mm';
    $('proofSize').textContent = showPage
        ? item + ' ' + description
        : '贴纸预览 ' + dimensions(width, height);
}

function openEditor(paper) {
    $('designSettings').hidden = paper;
    $('paperSettings').hidden = !paper;
    $('paperTab').setAttribute('aria-pressed', String(paper));
    $('designTab').setAttribute('aria-pressed', String(!paper));
    if (!$('editor').open) $('editor').showModal();
    $('editor').scrollTop = 0;
    refreshDesign();
}

function initPrinting() {
    restorePrintPreferences();
    const preset = $('preset');
    messages.forEach(([heading, headline], index) => {
        preset.add(new Option(heading + ' · ' + headline, index));
    });
    preset.add(new Option('自定义文案', 'custom'));
    for (const button of document.querySelectorAll('.messageInput button')) {
        const input = $(button.getAttribute('aria-controls'));
        button.onclick = () => {
            input.value = '';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.focus();
        };
    }
    let pending;
    $('editor').addEventListener('input', (event) => {
        const input = event.target;
        if (input === preset && preset.value !== 'custom') {
            textFields.forEach((id, i) => ($(id).value = messages[preset.value][i]));
        }
        if (textFields.includes(input.id)) preset.value = 'custom';
        if (input.id === 'size') $('widthMM').value = input.value;
        if (input.id === 'widthMM') {
            if (!input.value || !input.validity.valid) return;
            $('size').value = input.value;
        }
        if (
            input.name === 'frame' ||
            printSelects.includes(input.id) ||
            input.id === 'size' ||
            input.id === 'qrScale' ||
            input.id === 'widthMM'
        ) {
            savePrintPreferences();
        }
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(refreshDesign);
    });
    function adjust(id, delta) {
        const control = $(id);
        control.value = delta ? Number(control.value) + delta : control.defaultValue;
        control.dispatchEvent(new Event('input', { bubbles: true }));
    }
    $('qrDown').onclick = () => adjust('qrScale', -1);
    $('qrUp').onclick = () => adjust('qrScale', 1);
    $('qrReset').onclick = () => adjust('qrScale', 0);
    $('sizeDown').onclick = () => adjust('size', -1);
    $('sizeUp').onclick = () => adjust('size', 1);
    $('widthMM').onchange = () => {
        // The range clamps and rounds typed values to the supported millimeters.
        if ($('widthMM').value) $('size').value = $('widthMM').value;
        $('widthMM').value = $('size').value;
        savePrintPreferences();
        refreshDesign();
    };
    $('paperSummary').onclick =
        $('editPaper').onclick =
        $('paperTab').onclick =
        $('print').onclick =
            () => openEditor(true);
    $('editDesign').onclick = $('designTab').onclick = () => openEditor(false);
    $('closeEditor').onclick = $('done').onclick = () => $('editor').close();
    $('dialogPrint').onclick = () => {
        if ($('paperSettings').hidden) return openEditor(true);
        if (!qr) return;
        refreshDesign();
        $('editor').close();
        window.print();
    };
}
