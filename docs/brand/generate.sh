#!/bin/zsh
DEFS='<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#17A397"/><stop offset="0.55" stop-color="#0F766E"/><stop offset="1" stop-color="#0A5A53"/>
  </linearGradient>
  <linearGradient id="leaf" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0" stop-color="#5EEAD4"/><stop offset="1" stop-color="#A7F3D0"/>
  </linearGradient>
</defs>'
# Mark on a 1024 box: corner bracket, a leaf sprouting from its crook, an amber spark at the tip.
mark() { # $1 leaf fill, $2 spark fill, $3 corner fill, $4 midrib colour
cat <<M
  <path d="M300 250 V760 H810" fill="none" stroke="$3" stroke-width="128" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M394 666 C 372 470, 560 292, 796 300 C 800 540, 620 688, 394 666 Z" fill="$1"/>
  <path d="M420 640 C 520 520, 640 420, 760 336" fill="none" stroke="$4" stroke-width="22" stroke-linecap="round" opacity="0.95"/>
  <path d="M838 190 l 16 46 l 46 16 l -46 16 l -16 46 l -16 -46 l -46 -16 l 46 -16 Z" fill="$2"/>
M
}
svg() { echo "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"$1\" height=\"$1\" viewBox=\"0 0 $1 $1\">$DEFS$2</svg>"; }
FONT='-apple-system, Helvetica Neue, Arial, sans-serif'
svg 1024 "<rect width=\"1024\" height=\"1024\" fill=\"url(#bg)\"/>$(mark 'url(#leaf)' '#FBBF24' '#FFFFFF' '#FFFFFF')" > icon.svg
svg 1024 "<g transform=\"translate(512 512) scale(0.72) translate(-512 -512)\">$(mark 'url(#leaf)' '#FBBF24' '#FFFFFF' '#FFFFFF')</g>" > android-icon-foreground.svg
svg 1024 "<rect width=\"1024\" height=\"1024\" fill=\"url(#bg)\"/>" > android-icon-background.svg
svg 1024 "<g transform=\"translate(512 512) scale(0.72) translate(-512 -512)\">$(mark '#FFFFFF' '#FFFFFF' '#FFFFFF' 'none')</g>" > android-icon-monochrome.svg
svg 1024 "$(mark '#CCFBF1' '#FBBF24' '#FFFFFF' '#0F766E')" > splash-icon.svg
# Banners drawn in the top band of a square canvas, cropped afterwards.
svg 1024 "<g transform=\"translate(0 262)\"><rect width=\"1024\" height=\"500\" fill=\"url(#bg)\"/>
  <g transform=\"translate(60 50) scale(0.39)\">$(mark 'url(#leaf)' '#FBBF24' '#FFFFFF' '#FFFFFF')</g>
  <text x=\"480\" y=\"240\" font-family=\"$FONT\" font-size=\"150\" font-weight=\"800\" fill=\"#FFFFFF\" letter-spacing=\"-4\">Kona</text>
  <text x=\"486\" y=\"305\" font-family=\"$FONT\" font-size=\"38\" font-weight=\"600\" fill=\"#CCFBF1\">Leave every corner cleaner.</text>
  <text x=\"486\" y=\"356\" font-family=\"$FONT\" font-size=\"27\" font-weight=\"500\" fill=\"#99F6E4\">Spot it · Clean it · Prove it   #HarKonaSaaf</text></g>" > feature-graphic.svg
svg 1200 "<g transform=\"translate(0 400)\"><g transform=\"translate(20 20) scale(0.35)\"><rect width=\"1024\" height=\"1024\" rx=\"230\" fill=\"url(#bg)\"/>$(mark 'url(#leaf)' '#FBBF24' '#FFFFFF' '#FFFFFF')</g>
  <text x=\"420\" y=\"235\" font-family=\"$FONT\" font-size=\"190\" font-weight=\"800\" fill=\"#0F766E\" letter-spacing=\"-5\">Kona</text>
  <text x=\"428\" y=\"310\" font-family=\"$FONT\" font-size=\"44\" font-weight=\"600\" fill=\"#115E59\">Leave every corner cleaner.</text></g>" > logo-lockup.svg
# Quick Look flattens transparency onto white, so transparent layers go through AppKit (render.swift keeps alpha).
swiftc -O render.swift -o render 2>/dev/null
./render icon.svg icon.png 1024; ./render android-icon-foreground.svg android-icon-foreground.png 1024; ./render android-icon-monochrome.svg android-icon-monochrome.png 1024; ./render splash-icon.svg splash-icon.png 1024
for f in android-icon-background feature-graphic; do qlmanage -t -s 1024 $f.svg -o . >/dev/null 2>&1 && mv $f.svg.png $f.png; done
qlmanage -t -s 1200 logo-lockup.svg -o . >/dev/null 2>&1 && mv logo-lockup.svg.png logo-lockup.png
sips -c 500 1024 feature-graphic.png >/dev/null
sips -c 400 1200 logo-lockup.png >/dev/null
sips -z 64 64 icon.png --out favicon.png >/dev/null
sips -z 48 48 icon.png --out preview-48.png >/dev/null
sips -z 512 512 splash-icon.png --out splash-icon-512.png >/dev/null
file *.png | sed 's/PNG image data, //'
