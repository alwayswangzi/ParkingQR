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
const areaKeys = ['main', 'note'];
const areaRanges = new Map();
const editorTabs = ['design', 'area', 'paper'];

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
const printSelects = ['medium', 'labelSize', 'labelRadius', 'printContent'];

function savePrintPreferences() {
    const prefs = {
        frame: document.querySelector('input[name=frame]:checked').value,
        width: Number($('size').value),
        qrScale: Number($('qrScale').value),
    };
    for (const [id, { control }] of areaRanges) {
        if (control.value !== control.defaultValue) prefs[id] = Number(control.value);
    }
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
    for (const id of ['size', 'qrScale', ...areaRanges.keys()]) {
        const value = id === 'size' ? prefs.width : prefs[id];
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
    const pageWidth = label ? width : 210;
    const pageHeight = label ? height : 297;
    const printHeight = onlyQR ? width : height;
    const [top, title, note] = textFields.map((id) => $(id).value.trim());
    const areas = {};
    for (const key of areaKeys) {
        areas[key] = {
            width: Number($(key + 'Width').value) / 100,
            height: Number($(key + 'Height').value) / 100,
        };
    }
    return {
        label,
        labelRadius: label ? Number($('labelRadius').value) : 0,
        onlyQR,
        scale: Number($('qrScale').value) / 100,
        width,
        height,
        top,
        title,
        note,
        areas,
        mono: medium !== 'color',
        style: document.querySelector('input[name=frame]:checked').value,
        pageWidth,
        pageHeight,
        printHeight,
        offsetX: (pageWidth - width) / 2,
        offsetY: (pageHeight - printHeight) / 2,
    };
}

function dimensions(w, h) {
    return Number(w.toFixed(1)) + ' × ' + Number(h.toFixed(1)) + ' mm';
}

function refreshDesign() {
    const opt = printOptions();
    const { width, height, onlyQR, label, pageWidth, pageHeight, printHeight, offsetX, offsetY } = opt;
    const { codeSize, areas } = drawSticker(poster, qr, opt);
    poster.style.width = 'min(100%, ' + Math.min(324, (425 * width) / height) + 'px)';
    // Match the paper silhouette on screen. The actual border is drawn on the canvas.
    const radius = opt.labelRadius * 100;
    poster.style.borderRadius = radius ? `${radius / width}% / ${radius / height}%` : '';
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
    $('dialogPdf').hidden = !qr || $('paperSettings').hidden;
    $('dialogPrint').hidden = !qr;
    $('dialogPrint').textContent = $('paperSettings').hidden ? '打印设置' : '开始打印';
    const printCanvas = $('printImage');
    if (qr) {
        const image = onlyQR ? codeOnly(qr, Math.max(1440, width * 12)) : poster;
        printCanvas.width = image.width;
        printCanvas.height = image.height;
        printCanvas.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0);
    } else {
        printCanvas.width = printCanvas.height = 1;
    }
    // Physical sizes go directly to the browser's print engine. Screen pixels
    // and the size of the preview must not influence the size of a printout.
    $('pageRule').textContent = `
        @page {size: ${pageWidth}mm ${pageHeight}mm; margin: 0}
        @media print {
            #printImage {width:${width}mm; height:${printHeight}mm;
                left:${offsetX}mm;top:${offsetY}mm}
        }`;

    if (!$('editor').open) return opt;
    const showPage = !$('paperSettings').hidden;
    const proof = $('proof');
    proof.style.borderRadius = poster.style.borderRadius;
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
    if (!$('areaSettings').hidden) drawAreaGuides(pen, areas, opt);
    $('proofInfo').textContent = label ? paper + ' · 黑白' : paper + ' · 210 × 297 mm';
    $('proofSize').textContent = showPage
        ? item + ' ' + description
        : '贴纸预览 ' + dimensions(width, height);
    return opt;
}

function drawAreaGuides(pen, areas, opt) {
    const { width, height } = pen.canvas;
    pen.save();
    pen.lineWidth = 4;
    pen.setLineDash([14, 8]);
    pen.strokeStyle = '#c4481b';
    for (const key of areaKeys) {
        const box = areas[key];
        $(key + 'Dimensions').textContent = box
            ? dimensions(box.width * opt.width, box.height * opt.height)
            : '未填写文字';
        if (box) pen.strokeRect(box.x * width, box.y * height, box.width * width, box.height * height);
    }
    pen.restore();
    for (const { control, minus, plus, output } of areaRanges.values()) {
        output.textContent = control.value + '%';
        control.setAttribute('aria-valuetext', output.textContent);
        minus.disabled = control.value === control.min;
        plus.disabled = control.value === control.max;
    }
}

function openEditor(tab) {
    for (const name of editorTabs) {
        $(name + 'Settings').hidden = name !== tab;
        $(name + 'Tab').setAttribute('aria-pressed', String(name === tab));
    }
    if (!$('editor').open) $('editor').showModal();
    $('editor').scrollTop = 0;
    refreshDesign();
}

function adjustRange(id, delta) {
    const control = $(id);
    control.value = delta ? Number(control.value) + delta : control.defaultValue;
    control.dispatchEvent(new Event('input', { bubbles: true }));
}

function initAreaControls() {
    for (const key of areaKeys) {
        const group = $(key + 'Area');
        const name = $(key + 'Heading').textContent;
        group.querySelector('button').onclick = () => {
            $(key + 'Width').value = 100;
            adjustRange(key + 'Height', 0);
        };
        for (const [axis, label, max] of [['Width', '宽度', 110], ['Height', '高度', 130]]) {
            const row = $('areaRow').content.firstElementChild.cloneNode(true);
            const control = row.querySelector('input');
            const [minus, plus] = row.querySelectorAll('button');
            const output = row.querySelector('output');
            control.id = key + axis;
            control.max = max;
            control.setAttribute('aria-label', name + label);
            row.querySelector('label').htmlFor = control.id;
            row.querySelector('label').textContent = label;
            output.setAttribute('for', control.id);
            minus.setAttribute('aria-label', '减小' + name + label);
            plus.setAttribute('aria-label', '增大' + name + label);
            minus.onclick = () => adjustRange(control.id, -1);
            plus.onclick = () => adjustRange(control.id, 1);
            areaRanges.set(control.id, { control, minus, plus, output });
            group.appendChild(row);
        }
    }
}

function initPrinting() {
    initAreaControls();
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
            areaRanges.has(input.id) ||
            input.id === 'size' ||
            input.id === 'qrScale' ||
            input.id === 'widthMM'
        ) {
            savePrintPreferences();
        }
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(refreshDesign);
    });
    $('qrDown').onclick = () => adjustRange('qrScale', -1);
    $('qrUp').onclick = () => adjustRange('qrScale', 1);
    $('qrReset').onclick = () => adjustRange('qrScale', 0);
    $('sizeDown').onclick = () => adjustRange('size', -1);
    $('sizeUp').onclick = () => adjustRange('size', 1);
    $('widthMM').onchange = () => {
        // The range clamps and rounds typed values to the supported millimeters.
        if ($('widthMM').value) $('size').value = $('widthMM').value;
        $('widthMM').value = $('size').value;
        savePrintPreferences();
        refreshDesign();
    };
    $('paperSummary').onclick = $('editPaper').onclick = $('print').onclick = () => openEditor('paper');
    $('editDesign').onclick = () => openEditor('design');
    for (const tab of editorTabs) $(tab + 'Tab').onclick = () => openEditor(tab);
    $('closeEditor').onclick = $('done').onclick = () => $('editor').close();
    $('dialogPrint').onclick = () => {
        if ($('paperSettings').hidden) return openEditor('paper');
        if (!qr) return;
        refreshDesign();
        $('editor').close();
        window.print();
    };
}
