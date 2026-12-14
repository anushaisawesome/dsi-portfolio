import struct, zlib, json, sys
def png(path, w, h, rows):  # rows: list of bytes, RGBA
    raw = b''.join(b'\x00' + r for r in rows)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

def parse(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'RTFN'
    hsize = struct.unpack_from('<H', d, 12)[0]
    finf = hsize
    assert d[finf:finf+4] == b'FNIF'
    lineFeed = d[finf+9]
    cglpOff, cwdhOff, cmapOff = struct.unpack_from('<III', d, finf+8+12-12+8+4) if False else (None, None, None)
    # FINF layout after 8-byte header: u8 type, u8 lineFeed, u16 altChar, 3B defWidth, u8 enc, u32 cglp, u32 cwdh, u32 cmap
    b = finf + 8
    lineFeed = d[b+1]
    cglpOff, cwdhOff, cmapOff = struct.unpack_from('<III', d, b+8)
    c = cglpOff - 8
    assert d[c:c+4] == b'PLGC', d[c:c+4]
    cw, ch = d[c+8], d[c+9]
    csize = struct.unpack_from('<H', d, c+10)[0]
    baseline, maxw, bpp = d[c+12], d[c+13], d[c+14]
    nglyph = (struct.unpack_from('<I', d, c+4)[0] - 16) // csize
    glyphs = []
    for i in range(nglyph):
        off = c + 16 + i*csize
        bits = int.from_bytes(d[off:off+csize], 'big')
        total = csize*8
        px = []
        for y in range(ch):
            row = []
            for x in range(cw):
                idx = (y*cw + x)*bpp
                row.append((bits >> (total - idx - bpp)) & ((1<<bpp)-1))
            px.append(row)
        glyphs.append(px)
    # widths
    widths = {}
    w = cwdhOff - 8
    while w > 0:
        assert d[w:w+4] == b'HDWC'
        first, last, nxt = struct.unpack_from('<HHI', d, w+8)
        for t in range(first, last+1):
            o = w + 16 + (t-first)*3
            widths[t] = (struct.unpack_from('<b', d, o)[0], d[o+1], d[o+2])
        w = nxt - 8 if nxt else 0
    # cmap
    cmap = {}
    m = cmapOff - 8
    while m > 0:
        assert d[m:m+4] == b'PAMC'
        first, last, mtype = struct.unpack_from('<HHH', d, m+8)
        nxt = struct.unpack_from('<I', d, m+16)[0]
        base = m + 20
        if mtype == 0:
            t0 = struct.unpack_from('<H', d, base)[0]
            for ch_ in range(first, last+1): cmap[ch_] = t0 + ch_ - first
        elif mtype == 1:
            for i, ch_ in enumerate(range(first, last+1)):
                t = struct.unpack_from('<H', d, base + 2*i)[0]
                if t != 0xFFFF: cmap[ch_] = t
        else:
            n = struct.unpack_from('<H', d, base)[0]
            for i in range(n):
                ch_, t = struct.unpack_from('<HH', d, base + 2 + 4*i)
                cmap[ch_] = t
        m = nxt - 8 if nxt else 0
    return dict(cw=cw, ch=ch, baseline=baseline, bpp=bpp, lineFeed=lineFeed, glyphs=glyphs, widths=widths, cmap=cmap)

def export(src, name, outdir):
    f = parse(src)
    keep = [c for c in sorted(f['cmap']) if (0x20 <= c <= 0x24F) or c in (0x2018,0x2019,0x201C,0x201D,0x2026,0x2022,0x00B7,0x2190,0x2191,0x2192,0x2193,0x2665)]
    cols = 32
    rows_n = (len(keep)+cols-1)//cols
    W, H = cols*f['cw'], rows_n*f['ch']
    img = [[(0,0,0,0)]*W for _ in range(H)]
    meta = {'cellW': f['cw'], 'cellH': f['ch'], 'baseline': f['baseline'], 'lineFeed': f['lineFeed'], 'bpp': f['bpp'], 'glyphs': {}}
    levels = (1<<f['bpp'])-1
    for i, code in enumerate(keep):
        t = f['cmap'][code]
        gx, gy = (i % cols)*f['cw'], (i//cols)*f['ch']
        g = f['glyphs'][t]
        for y in range(f['ch']):
            for x in range(f['cw']):
                v = g[y][x]
                if v: img[gy+y][gx+x] = (255,255,255, round(255*v/levels))
        left, gw, cwid = f['widths'].get(t, (0, f['cw'], f['cw']))
        meta['glyphs'][code] = [gx, gy, left, gw, cwid]
    png(f'{outdir}/{name}.png', W, H, [bytes(sum((list(p) for p in r), [])) for r in img])
    json.dump(meta, open(f'{outdir}/{name}.json', 'w'))
    print(name, 'cell', f['cw'], f['ch'], 'baseline', f['baseline'], 'bpp', f['bpp'], 'glyphs', len(keep), 'atlas', W, H)

for n in ('large', 'small'):
    export(f'/tmp/dsifont/{n}.nftr', n, sys.argv[1])
