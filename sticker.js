'use strict';

// Use the matrix from the pinned QRCode.js instead of scaling its canvas twice.
// Snap module boundaries to whole pixels to keep fine size adjustments sharp.
function makeMatrix(data) {
    const renderer = new QRCode(document.createElement('div'), {
        text: data,
        width: 160,
        height: 160,
        correctLevel: QRCode.CorrectLevel.H,
    });
    return renderer._oQRCode;
}

function paintCode(ctx, matrix, x, y, size) {
    const count = matrix.getModuleCount();
    const side = Math.round(size);
    const left = Math.round(x + (size - side) / 2);
    const top = Math.round(y + (size - side) / 2);
    // Reserve four modules of white space on each side. Adjacent dark cells
    // share the same snapped edge even when the pitch is fractional.
    const edge = Array.from({ length: count + 1 }, (_, i) => Math.round(((i + 4) * side) / (count + 8)));
    ctx.fillStyle = '#fff';
    ctx.fillRect(left, top, side, side);
    ctx.fillStyle = '#000';
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (matrix.isDark(r, c))
                ctx.fillRect(left + edge[c], top + edge[r], edge[c + 1] - edge[c], edge[r + 1] - edge[r]);
        }
    }
    return side;
}

function codeOnly(matrix, size = 1440) {
    const c = document.createElement('canvas');
    const modules = matrix.getModuleCount() + 8;
    c.width = c.height = Math.floor(size / modules) * modules;
    paintCode(c.getContext('2d'), matrix, 0, 0, c.width);
    return c;
}

// Fit captions to their own rectangle. Never let a long message cover the code.
function caption(ctx, text, x, y, width, height, weight, color, maxLines = 1) {
    if (!text) return;
    const chars = Array.from(text);
    // Prefer a natural phrase boundary for short Chinese labels.
    const parts = text.match(/^(.{2,8}[，。！？、]|扫码|有事)(.+)$/u);
    const family = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
    ctx.font = weight + ' 100px ' + family;
    let lines = [],
        px = 0;
    for (let rows = 1; rows <= Math.min(maxLines, chars.length); rows++) {
        const n = Math.ceil(chars.length / rows);
        const candidate = [];
        for (let i = 0; i < chars.length; i += n) candidate.push(chars.slice(i, i + n).join(''));
        if (rows === 2 && parts && Math.abs(parts[1].length - parts[2].length) <= 3) {
            candidate.splice(0, candidate.length, parts[1], parts[2]);
        }
        if (candidate.length > 1 && Array.from(candidate[candidate.length - 1]).length === 1) continue;
        if (candidate.slice(1).some((line) => /^[，。！？、：；.,!?]/u.test(line))) continue;
        const widest = Math.max(...candidate.map((line) => ctx.measureText(line).width));
        const fit = Math.min(height / (1.2 * candidate.length), (width * 100) / widest);
        if (fit > px) {
            px = fit;
            lines = candidate;
        }
    }
    ctx.font = weight + ' ' + px + 'px ' + family;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    lines.forEach((line, i) =>
        ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * px * 1.17 + px * 0.04, width)
    );
}

function drawCorners(ctx, x, y, w, h, length) {
    ctx.beginPath();
    for (const dx of [1, -1])
        for (const dy of [1, -1]) {
            const left = x + (dx === 1 ? 0 : w),
                top = y + (dy === 1 ? 0 : h);
            ctx.moveTo(left + dx * length, top);
            ctx.lineTo(left, top);
            ctx.lineTo(left, top + dy * length);
        }
    ctx.stroke();
}

function placeholder(ctx, x, y, size) {
    const edge = size * 0.86;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, size, size);
    ctx.translate(x + size / 2, y + size / 2);
    ctx.scale(edge / 760, edge / 760);
    ctx.fillStyle = '#f5f5f1';
    ctx.fillRect(-380, -380, 760, 760);
    ctx.strokeStyle = '#98a2a1';
    ctx.lineWidth = 12;
    drawCorners(ctx, -380, -380, 760, 760, 105);
    ctx.strokeStyle = '#4a5659';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(
        new Path2D(
            'M-151 26V-27L-122 -60 -94 -135Q-91 -148 -72 -148H72Q91 -148 94 -135L122 -60 151 -27V26Z M-120 -60H120 M-130 26V54H-96V26 M130 26V54H96V26'
        )
    );
    ctx.strokeStyle = '#cf481a';
    ctx.stroke(new Path2D('M-107 -16H-72M107 -16H72'));
    caption(ctx, '等待生成二维码', 0, 158, 625, 60, 500, '#5b6769');
    ctx.restore();
}

function frame(ctx, style, w, h, bar, accent) {
    const unit = Math.min(w, h);
    const inset = unit * 0.013;
    ctx.save();
    ctx.lineWidth = unit * 0.012;
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    if (style === 'stripe') {
        ctx.fillStyle = '#172023';
        ctx.strokeStyle = ctx.fillStyle;
        ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
        if (bar) {
            ctx.fillRect(inset, inset, w - 2 * inset, bar - inset);
            ctx.fillStyle = accent;
            for (const start of [0.075, 0.805])
                for (let i = 0; i < 3; i++) {
                    const a = w * (start + i * 0.047);
                    ctx.beginPath();
                    ctx.moveTo(a, bar * 0.7);
                    ctx.lineTo(a + w * 0.026, bar * 0.34);
                    ctx.lineTo(a + w * 0.054, bar * 0.34);
                    ctx.lineTo(a + w * 0.028, bar * 0.7);
                    ctx.fill();
                }
        }
    } else if (style === 'double') {
        ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
        ctx.lineWidth = unit * 0.004;
        ctx.strokeRect(2.3 * inset, 2.3 * inset, w - 4.6 * inset, h - 4.6 * inset);
    } else if (style === 'round') {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, unit * 0.09);
        else ctx.rect(inset, inset, w - 2 * inset, h - 2 * inset);
        ctx.stroke();
        if (bar) {
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(w * 0.18, bar * 0.15, w * 0.64, bar * 0.84, bar * 0.4);
            else ctx.rect(w * 0.18, bar * 0.15, w * 0.64, bar * 0.84);
            ctx.fill();
        }
    } else if (style === 'ticket') {
        ctx.setLineDash([unit * 0.032, unit * 0.017]);
        ctx.lineWidth = unit * 0.008;
        ctx.strokeRect(inset * 1.5, inset * 1.5, w - 3 * inset, h - 3 * inset);
        if (bar) ctx.fillRect(w * 0.32, bar, w * 0.36, unit * 0.006);
    } else if (style === 'corners') {
        ctx.lineWidth = unit * 0.025;
        drawCorners(ctx, 2 * inset, 2 * inset, w - 4 * inset, h - 4 * inset, unit * 0.14);
    }
    ctx.restore();
}

// The order and dimensions of label stock are physical (width × height).
// Landscape labels place the message beside the QR rather than stretching it.
function drawSticker(canvas, matrix, options) {
    const { width, height, style, top, title, note, mono, scale = 1 } = options;
    const density = Math.max(12, 1440 / Math.max(width, height));
    const w = (canvas.width = Math.round(width * density));
    const h = (canvas.height = Math.round(height * density));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const ink = '#172023';
    const colors = {
        stripe: '#ff8746',
        double: '#245ab5',
        round: '#12684f',
        ticket: '#9c4c20',
        corners: '#c23628',
        plain: ink,
    };
    const accent = mono && style === 'stripe' ? '#fff' : colors[style];
    const wide = w > h;
    // Lay out the frame and captions at 100%, independent of the QR scale.
    const bar = top ? h * (wide ? 0.177 : 0.128) : 0;
    const heading = title ? h * 0.145 : 0;
    const footer = note ? h * 0.117 : 0;
    const above = (bar || h * 0.03) + heading;
    const below = footer || h * 0.035;
    const base = wide
        ? Math.min(title || note ? 0.586 * w : 0.9 * w, h - bar - h * 0.086, h * 0.83)
        : Math.min(w * 0.82, h - above - below);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    frame(ctx, style, w, h, bar, accent);
    const lightHeader = style === 'stripe' || style === 'round';
    const letterSpaced = top.length <= 5 ? Array.from(top).join(' ') : top;
    caption(ctx, letterSpaced, w / 2, bar * 0.56, w * 0.56, bar * 0.55, 750, lightHeader ? '#fff' : accent);
    const mainInk = style === 'stripe' ? ink : accent;
    // Scale each text box around its original center. Keep the geometry
    // for the editor overlay, which is never painted onto the sticker.
    const areas = {};
    function message(key, text, x, y, boxWidth, boxHeight, weight, color, lines) {
        if (!text) return;
        const size = options.areas?.[key];
        const cw = boxWidth * (size?.width ?? 1);
        const ch = boxHeight * (size?.height ?? 1);
        areas[key] = { x: (x - cw / 2) / w, y: (y - ch / 2) / h, width: cw / w, height: ch / h };
        caption(ctx, text, x, y, cw, ch, weight, color, lines);
    }
    if (wide) {
        const heightLeft = h - bar - h * 0.066;
        const start = 0.045 * h + base + 0.012 * w,
            room = w - start - h * (style === 'corners' ? 0.11 : 0.065),
            center = start + room / 2;
        message(
            'main',
            title,
            center,
            bar + heightLeft * (note ? 0.37 : 0.53),
            room,
            heightLeft * (note ? 0.49 : 0.7),
            850,
            mainInk,
            3
        );
        message(
            'note',
            note,
            center,
            bar + heightLeft * (title ? 0.82 : 0.54),
            room,
            heightLeft * (title ? 0.3 : 0.58),
            600,
            ink,
            3
        );
    } else {
        message('main', title, w / 2, above - heading * 0.47, w * 0.855, heading * 0.71, 850, mainInk, 2);
        message('note', note, w / 2, h - footer * 0.6, w * 0.835, footer * 0.61, 600, ink, 2);
    }

    // Draw the QR last so its quiet zone can cover text. Keep the outer
    // frame clear when an enlarged code approaches the edge of a wide label.
    const side = base * scale;
    const inset = style === 'plain' ? 0 : h * (style === 'stripe' ? 0.02 : 0.04);
    const x = wide && (title || note) ? Math.max(inset, 0.045 * h + (base - side) / 2) : (w - side) / 2;
    const y = wide
        ? Math.min((h + bar - side) / 2, h - inset - side)
        : (h + above - below - side) / 2;
    const rendered = matrix ? paintCode(ctx, matrix, x, y, side) : side;
    if (!matrix) placeholder(ctx, x, y, side);
    if (mono) {
        // Map all ink (including colored glyphs) to pure black for thermal labels.
        const image = ctx.getImageData(0, 0, w, h);
        const bytes = image.data;
        for (let i = 0; i < bytes.length; i += 4) {
            const level = bytes[i] * 0.299 + bytes[i + 1] * 0.587 + bytes[i + 2] * 0.114;
            bytes[i] = bytes[i + 1] = bytes[i + 2] = level < 178 ? 0 : 255;
        }
        ctx.putImageData(image, 0, 0);
    }
    return { codeSize: (rendered * width) / w, areas };
}
