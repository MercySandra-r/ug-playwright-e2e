// @ts-check
const zlib = require('zlib');

/**
 * Text of a PDF, read with Node's zlib only (no PDF library). Enough for the PDFs the
 * application generates in the browser ("Download as PDF" on Preview, checked 2026-12-14):
 * Flate-compressed page streams, embedded subset fonts whose glyph codes are mapped to
 * Unicode by a ToUnicode CMap, text drawn with Tj / TJ. Not a general PDF parser: no
 * encryption, object streams, Type 3 fonts or images (scanned text).
 *
 * Returns one string per text object (BT ... ET), in drawing order; a line on the page
 * can be split over several of them.
 */

/**
 * @param {Buffer} pdf
 * @returns {{ pages: string[][], text: string }} pages: the text pieces of each page;
 *   text: everything joined with spaces, whitespace collapsed (for "contains" checks)
 */
function readPdfText(pdf) {
    const s = pdf.toString('latin1');
    /** @type {Map<number, { dict: string, stream: Buffer|null }>} */
    const objects = new Map();
    const objRe = /(\d+)\s+0\s+obj\b/g;
    let m;
    while ((m = objRe.exec(s))) {
        const start = m.index + m[0].length;
        const end = s.indexOf('endobj', start);
        if (end < 0) break;
        const body = s.slice(start, end);
        const streamAt = body.search(/stream\r?\n/);
        let dict = body;
        /** @type {Buffer|null} */
        let stream = null;
        if (streamAt >= 0) {
            dict = body.slice(0, streamAt);
            const dataStart = start + streamAt + (body.slice(streamAt).match(/^stream\r?\n/) || [''])[0].length;
            const dataEnd = s.lastIndexOf('endstream', end);
            let raw = pdf.subarray(dataStart, dataEnd);
            if (/\/FlateDecode/.test(dict)) {
                try { raw = zlib.inflateSync(raw); } catch { raw = zlib.inflateSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH }); }
            }
            stream = raw;
        }
        objects.set(Number(m[1]), { dict, stream });
        objRe.lastIndex = end;
    }

    /** @param {string} text @param {string} key */
    const ref = (text, key) => {
        const r = text.match(new RegExp(`/${key}\\s+(\\d+)\\s+0\\s+R`));
        return r ? Number(r[1]) : null;
    };
    /** Follow "N 0 R" to the object's dictionary text. @param {string} text @param {string} key */
    const dictOf = (text, key) => {
        const r = ref(text, key);
        if (r !== null) return objects.get(r)?.dict || '';
        const inline = text.match(new RegExp(`/${key}\\s*<<([\\s\\S]*?)>>`));
        return inline ? inline[1] : '';
    };

    /** @type {Map<number, Map<string, string>>} font object -> glyph code (hex) -> text */
    const cmaps = new Map();
    /** @param {number} fontObj */
    const cmapFor = (fontObj) => {
        if (cmaps.has(fontObj)) return /** @type {Map<string, string>} */ (cmaps.get(fontObj));
        /** @type {Map<string, string>} */
        const map = new Map();
        const toUni = ref(objects.get(fontObj)?.dict || '', 'ToUnicode');
        const cm = toUni !== null ? objects.get(toUni)?.stream?.toString('latin1') || '' : '';
        // A destination can hold several UTF-16 units with spaces between them: a ligature,
        // e.g. <0066 0069> for "fi".
        const hexToText = (/** @type {string} */ h) => {
            const hex = h.replace(/\s+/g, '');
            let out = '';
            for (let i = 0; i + 4 <= hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
            return out;
        };
        for (const block of cm.match(/beginbfchar([\s\S]*?)endbfchar/g) || []) {
            for (const [, src, dst] of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F\s]+)>/g)) map.set(src.toLowerCase(), hexToText(dst));
        }
        for (const block of cm.match(/beginbfrange([\s\S]*?)endbfrange/g) || []) {
            for (const [, lo, hi, rest] of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(\[[^\]]*\]|<[0-9a-fA-F\s]+>)/g)) {
                const width = lo.length;
                const a = parseInt(lo, 16);
                const b = parseInt(hi, 16);
                const list = rest.startsWith('[') ? [...rest.matchAll(/<([0-9a-fA-F\s]+)>/g)].map((x) => x[1]) : null;
                for (let c = a; c <= b; c++) {
                    const key = c.toString(16).padStart(width, '0');
                    if (list) map.set(key, hexToText(list[c - a] || ''));
                    else map.set(key, hexToText((parseInt(rest.slice(1, -1), 16) + (c - a)).toString(16).padStart(rest.length - 2, '0')));
                }
            }
        }
        cmaps.set(fontObj, map);
        return map;
    };

    /** @type {string[][]} */
    const pages = [];
    // Pages in document order: the Kids of the page tree, else object order.
    const pageObjs = [...objects.entries()].filter(([, o]) => /\/Type\s*\/Page\b/.test(o.dict)).map(([n]) => n);
    const root = [...objects.values()].find((o) => /\/Type\s*\/Pages\b/.test(o.dict));
    const kids = root ? [...(root.dict.match(/\/Kids\s*\[([^\]]*)\]/)?.[1] || '').matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1])) : [];
    for (const pageNo of kids.length ? kids : pageObjs) {
        const page = objects.get(pageNo);
        if (!page) continue;
        const resources = dictOf(page.dict, 'Resources');
        const fontDict = dictOf(resources, 'Font');
        /** @type {Map<string, number>} */
        const fonts = new Map([...fontDict.matchAll(/\/([^\s/<>]+)\s+(\d+)\s+0\s+R/g)].map((x) => [x[1], Number(x[2])]));
        const contentRefs = (() => {
            const arr = page.dict.match(/\/Contents\s*\[([^\]]*)\]/);
            if (arr) return [...arr[1].matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1]));
            const one = ref(page.dict, 'Contents');
            return one !== null ? [one] : [];
        })();
        const content = contentRefs.map((r) => objects.get(r)?.stream?.toString('latin1') || '').join('\n');
        /** @type {string[]} */
        const pieces = [];
        for (const [, block] of content.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)) {
            let font = /** @type {Map<string, string>} */ (new Map());
            let text = '';
            const tokens = block.matchAll(/\/([^\s/]+)\s+[\d.]+\s+Tf|\[((?:[^\]\\]|\\.)*)\]\s*TJ|<([0-9a-fA-F]*)>\s*Tj|\(((?:[^)\\]|\\.)*)\)\s*Tj/g);
            for (const t of tokens) {
                if (t[1]) {
                    const obj = fonts.get(t[1]);
                    font = obj !== undefined ? cmapFor(obj) : new Map();
                    continue;
                }
                const decodeHex = (/** @type {string} */ h) => {
                    let out = '';
                    const width = font.size && [...font.keys()][0].length === 2 ? 2 : 4;
                    for (let i = 0; i + width <= h.length; i += width) {
                        const code = h.slice(i, i + width).toLowerCase();
                        out += font.get(code) ?? String.fromCharCode(parseInt(code, 16));
                    }
                    return out;
                };
                const literal = (/** @type {string} */ l) => l.replace(/\\([()\\])/g, '$1');
                if (t[2] !== undefined) {
                    for (const part of t[2].matchAll(/<([0-9a-fA-F]*)>|\(((?:[^)\\]|\\.)*)\)|(-?[\d.]+)/g)) {
                        if (part[1] !== undefined) text += decodeHex(part[1]);
                        else if (part[2] !== undefined) text += literal(part[2]);
                        // A large negative kern is a word gap.
                        else if (Number(part[3]) < -200) text += ' ';
                    }
                } else if (t[3] !== undefined) text += decodeHex(t[3]);
                else if (t[4] !== undefined) text += literal(t[4]);
            }
            if (text.trim()) pieces.push(text);
        }
        pages.push(pieces);
    }
    // Pieces are joined with a space, except after "/" or "-": the PDF breaks lines there
    // ("They/" + "Them", "Pre-" + "law").
    const text = pages.flat()
        .reduce((all, piece) => (/[/-]$/.test(all) ? all + piece : `${all} ${piece}`), '')
        .replace(/\s+/g, ' ').trim();
    return { pages, text };
}

module.exports = { readPdfText };
