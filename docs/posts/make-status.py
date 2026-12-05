#!/usr/bin/env python3 -I
"""Kona status graphic generator.

  python3 -I make-status.py 2026-12-05-status.json            # all formats
  python3 -I make-status.py 2026-12-05-status.json x ig       # pick formats

Formats: x (1600x900), ig (1080x1080), igp (1080x1350 portrait).
Renders with macOS Quick Look (qlmanage) + sips; no other tools needed.
Theme rules live in THEME.md. Keep list items short (see limits there).
"""
import json, os, subprocess, sys
from xml.sax.saxutils import escape as esc

FORMATS = {"x": (1600, 900), "ig": (1080, 1080), "igp": (1080, 1350)}
FONT = "Helvetica Neue, Arial, sans-serif"
C = dict(teal1="#17A397", teal2="#0F766E", teal3="#0A5A53", white="#FFFFFF", mint="#99F6E4",
         mint2="#CCFBF1", paper="#F0FDFA", amber="#FBBF24", amber2="#FDE68A", green="#34D399",
         ink="#063F3A", leaf1="#5EEAD4", leaf2="#A7F3D0")

MARK = (
  '<path d="M300 250 V760 H810" fill="none" stroke="#FFFFFF" stroke-width="128" stroke-linecap="round" stroke-linejoin="round"/>'
  '<path d="M394 666 C 372 470, 560 292, 796 300 C 800 540, 620 688, 394 666 Z" fill="url(#leaf)"/>'
  '<path d="M420 640 C 520 520, 640 420, 760 336" fill="none" stroke="#FFFFFF" stroke-width="22" stroke-linecap="round"/>'
  '<path d="M838 190 l 16 46 l 46 16 l -46 16 l -16 46 l -16 -46 l -46 -16 l 46 -16 Z" fill="#FBBF24"/>')

def text(x, y, s, size, weight, fill, anchor="start", extra=""):
    return (f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}" {extra}>{esc(s)}</text>')

def check(x, y, r):
    return (f'<circle cx="{x+r}" cy="{y+r}" r="{r}" fill="{C["green"]}"/>'
            f'<path d="M{x+r*0.5} {y+r*1.05} l{r*0.38} {r*0.38} l{r*0.7} -{r*0.78}" fill="none" stroke="{C["ink"]}" '
            f'stroke-width="{r*0.22}" stroke-linecap="round" stroke-linejoin="round"/>')

def ring(x, y, r):
    return f'<circle cx="{x+r}" cy="{y+r}" r="{r*0.88}" fill="none" stroke="{C["amber"]}" stroke-width="{r*0.25}"/>'

def card(x, y, w, h, title, title_color, items, bullet, fs, row, note=None, fill="#FFFFFF", op=0.10):
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{int(fs*0.95)}" fill="{fill}" fill-opacity="{op}"/>']
    pad = int(fs * 1.35)
    out.append(text(x + pad, y + pad + fs * 0.95, title, int(fs * 1.13), 800, title_color))
    cy = y + pad + fs * 1.7
    r = fs * 0.53
    for it in items:
        out.append(bullet(x + pad, cy + fs * 0.15, r))
        out.append(text(x + pad + r * 3.1, cy + fs * 0.95, it, fs, 500, C["paper"]))
        cy += row
    if note:
        out.append(text(x + pad, y + h - pad * 0.9, note, int(fs * 0.87), 600, C["mint"]))
    return "\n".join(out)

def build(spec, fmt):
    W, H = FORMATS[fmt]
    S = max(W, H)                      # square canvas for Quick Look, cropped afterwards
    ox, oy = (S - W) // 2, (S - H) // 2
    two_col = fmt == "x"
    P = 70 if two_col else 60
    # font scale: shrink until everything fits the height budget
    fs = 30 if two_col else 29
    while True:
        row = int(fs * 2.0)
        head_h = int(fs * 7.4) if two_col else int(fs * 9.0)
        n1, n2 = len(spec["shipped"]), len(spec["pending"])
        pad = int(fs * 1.35)
        h1 = pad * 2 + int(fs * 1.7) + n1 * row - int(fs * 0.5)
        h2 = pad * 2 + int(fs * 1.7) + n2 * row + (int(fs * 1.3) if spec.get("pending_note") else -int(fs * 0.5))
        foot_h = int(fs * 3.6)
        if two_col:
            body = max(h1, h2); h1 = h2 = body
        else:
            body = h1 + int(fs * 0.9) + h2
        total = head_h + body + int(fs * 1.2) + foot_h
        if total <= H - P or fs <= 20:
            break
        fs -= 1
    g = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">',
         '<defs>',
         f'<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{C["teal1"]}"/>'
         f'<stop offset="0.55" stop-color="{C["teal2"]}"/><stop offset="1" stop-color="{C["teal3"]}"/></linearGradient>',
         f'<linearGradient id="leaf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="{C["leaf1"]}"/>'
         f'<stop offset="1" stop-color="{C["leaf2"]}"/></linearGradient>',
         '</defs>', f'<g transform="translate({ox} {oy})">',
         f'<rect width="{W}" height="{H}" fill="url(#bg)"/>']
    # Header: mark, wordmark, DAY badge (hero), tagline
    mk = fs * 6.3 / 1024
    g.append(f'<g transform="translate({P} {P - fs*0.3}) scale({mk:.4f})">{MARK}</g>')
    wx = P + fs * 7.3
    g.append(text(wx, P + fs * 2.4, "Kona", int(fs * 2.8), 800, C["white"], extra='letter-spacing="-2"'))
    # badge
    day = f'DAY {spec["day"]}'
    bw, bh = int(fs * 1.5 * len(day) * 0.62 + fs * 1.8), int(fs * 2.6)
    bx = W - P - bw
    g.append(f'<rect x="{bx}" y="{P - fs*0.2}" width="{bw}" height="{bh}" rx="{bh//2}" fill="{C["amber"]}"/>')
    g.append(text(bx + bw / 2, P - fs * 0.2 + bh * 0.69, day, int(fs * 1.5), 900, C["ink"], "middle", 'letter-spacing="1"'))
    lab = spec.get("label", "status")
    g.append(text(bx + bw / 2, P - fs * 0.2 + bh + fs * 1.05, lab, int(fs * 0.9), 700, C["mint"], "middle",
                  'letter-spacing="3"'))
    if two_col:
        g.append(text(wx, P + fs * 4.0, spec["tagline"], int(fs * 1.0), 500, C["mint2"]))
    else:
        g.append(text(P, P + fs * 6.4, spec["tagline"], int(fs * 1.0), 500, C["mint2"]))
    # Cards
    y0 = P + head_h - fs * 1.4
    if two_col:
        cw = (W - 2 * P - fs * 1.7) // 2
        g.append(card(P, y0, cw, h1, spec["shipped_title"], C["white"], spec["shipped"], check, fs, row))
        g.append(card(P + cw + fs * 1.7, y0, cw, h2, spec["pending_title"], C["amber2"], spec["pending"], ring, fs, row,
                      spec.get("pending_note"), fill=C["ink"], op=0.45))
    else:
        cw = W - 2 * P
        g.append(card(P, y0, cw, h1, spec["shipped_title"], C["white"], spec["shipped"], check, fs, row))
        g.append(card(P, y0 + h1 + fs * 0.9, cw, h2, spec["pending_title"], C["amber2"], spec["pending"], ring, fs, row,
                      spec.get("pending_note"), fill=C["ink"], op=0.45))
    # Footer
    fy = H - P - fs * 1.6
    g.append(text(P, fy, spec["footer"], int(fs * 1.13), 700, C["white"]))
    g.append(text(P, fy + fs * 1.55, spec["hashtags"], int(fs * 0.87), 600, C["mint"]))
    if spec.get("footer_right") and two_col:
        g.append(text(W - P, fy + fs * 1.55, spec["footer_right"], int(fs * 0.87), 600, C["mint2"], "end"))
    elif spec.get("footer_right"):
        g.append(text(W - P, fy, spec["footer_right"], int(fs * 0.8), 600, C["mint2"], "end"))
    g.append("</g></svg>")
    return "\n".join(g), W, H, S

def main():
    spec_path = sys.argv[1]
    fmts = sys.argv[2:] or list(FORMATS)
    spec = json.load(open(spec_path))
    base = os.path.splitext(os.path.basename(spec_path))[0]
    outdir = os.path.dirname(os.path.abspath(spec_path))
    for fmt in fmts:
        svg, W, H, S = build(spec, fmt)
        svg_path = os.path.join(outdir, f"{base}-{fmt}.svg")
        open(svg_path, "w").write(svg)
        subprocess.run(["qlmanage", "-t", "-s", str(S), svg_path, "-o", outdir], capture_output=True)
        png = os.path.join(outdir, f"{base}-{fmt}.png")
        os.replace(svg_path + ".png", png)
        subprocess.run(["sips", "-c", str(H), str(W), png], capture_output=True)
        os.remove(svg_path)
        print(png, f"{W}x{H}")

if __name__ == "__main__":
    main()
