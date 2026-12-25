'use strict';

// A single PDF page containing the full-resolution print canvas. No form
// values, contact URLs or separate text layers are added to the document.
async function makePrintPdf(canvas, layout) {
    const { pageWidth, pageHeight, width, printHeight, offsetX, offsetY } = layout;
    const gray = layout.mono || layout.onlyQR;
    const { width: cols, height: rows } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, 0, cols, rows);

    // The print canvas is opaque. Pack gray or RGB samples in the same buffer.
    let length = 0;
    for (let i = 0; i < data.length; i += 4) {
        data[length++] = data[i];
        if (!gray) {
            data[length++] = data[i + 1];
            data[length++] = data[i + 2];
        }
    }
    let pixels = new Blob([data.subarray(0, length)]);
    let filter = '';
    if (typeof CompressionStream === 'function') {
        const compressed = pixels.stream().pipeThrough(new CompressionStream('deflate'));
        pixels = await new Response(compressed).blob();
        filter = '/Filter /FlateDecode';
    }

    const pt = (mm) => ((mm * 72) / 25.4).toFixed(4);
    // The page is centered, so the PDF bottom margin equals the print top margin.
    const placement = [width, 0, 0, printHeight, offsetX, offsetY].map(pt).join(' ');
    const drawing = new Blob([`q\n${placement} cm\n/Sticker Do\nQ\n`]);
    const stream = (attrs, bytes) =>
        new Blob([`<< ${attrs} /Length ${bytes.size} >>\nstream\n`, bytes, '\nendstream']);
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(pageWidth)} ${pt(pageHeight)}]
            /Resources << /XObject << /Sticker 5 0 R >> >> /Contents 4 0 R >>`,
        stream('', drawing),
        stream(
            `/Type /XObject /Subtype /Image /Width ${cols} /Height ${rows}
             /ColorSpace /${gray ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 ${filter}`,
            pixels
        ),
    ];

    // PDF cross-references are byte offsets from the start of the file.
    const header = new Blob(['%PDF-1.6\n%', Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3, 10)]);
    const parts = [header];
    let offset = header.size;
    const count = objects.length + 1;
    let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
    objects.forEach((body, i) => {
        const object = new Blob([`${i + 1} 0 obj\n`, body, '\nendobj\n']);
        xref += String(offset).padStart(10, '0') + ' 00000 n \n';
        parts.push(object);
        offset += object.size;
    });
    parts.push(xref, `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
}
