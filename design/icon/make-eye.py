import math, random
random.seed(11)
CX, CY = 540, 556          # eye centre
out = []
add = out.append
add('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
 <clipPath id="sq"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
 <linearGradient id="sc" x1="0.15" y1="0" x2="0.85" y2="1">
  <stop offset="0" stop-color="#5ccf7e"/><stop offset="0.35" stop-color="#23803f"/><stop offset="0.8" stop-color="#0b3a1b"/><stop offset="1" stop-color="#03130a"/>
 </linearGradient>
 <linearGradient id="scDark" x1="0.15" y1="0" x2="0.85" y2="1">
  <stop offset="0" stop-color="#2f8a4b"/><stop offset="0.5" stop-color="#114a24"/><stop offset="1" stop-color="#021008"/>
 </linearGradient>
 <linearGradient id="plate" x1="0.1" y1="0" x2="0.6" y2="1">
  <stop offset="0" stop-color="#6ee08f"/><stop offset="0.3" stop-color="#2a9149"/><stop offset="0.75" stop-color="#0e4521"/><stop offset="1" stop-color="#020d06"/>
 </linearGradient>
 <filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000" flood-opacity="0.85"/></filter>
 <filter id="shBig" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="22" stdDeviation="18" flood-color="#000" flood-opacity="0.95"/></filter>
 <radialGradient id="iris" cx="50%" cy="50%" r="50%">
  <stop offset="0" stop-color="#ffd0a8"/><stop offset="0.1" stop-color="#ff6a3a"/><stop offset="0.3" stop-color="#e81f2c"/>
  <stop offset="0.62" stop-color="#8e0a18"/><stop offset="0.86" stop-color="#3a0309"/><stop offset="1" stop-color="#0d0103"/>
 </radialGradient>
 <radialGradient id="redGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff2238" stop-opacity="0.5"/><stop offset="1" stop-color="#ff2238" stop-opacity="0"/></radialGradient>
 <radialGradient id="vig" cx="50%" cy="56%" r="64%"><stop offset="0.4" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.92"/></radialGradient>
 <linearGradient id="browShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.95"/><stop offset="0.6" stop-color="#000" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
 <filter id="irisTex" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency="0.035" numOctaves="3" seed="9" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0.2  0 0 0 0 0  0 0 0 0 0.02  0 0 0 -2.2 1.3" result="m"/><feComposite in="m" in2="SourceGraphic" operator="in"/></filter>
 <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
 <filter id="blur14" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
 <filter id="glow" x="-300%" y="-20%" width="700%" height="140%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.5 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
 <path id="eyeShape" d="M206 612 C 330 520, 520 452, 680 430 C 760 420, 820 432, 860 456 C 820 584, 680 690, 500 694 C 380 696, 286 670, 206 612 Z"/>
 <clipPath id="eyeClip"><use href="#eyeShape"/></clipPath>
</defs>
<g clip-path="url(#sq)">
<rect x="100" y="100" width="824" height="824" fill="#020b06"/>
''')
# scales: rows of keeled scales flowing back (to the right/up) around the eye, bigger further away
scales = []
for row in range(-18, 19):
    for col in range(-15, 16):
        x = 512 + col * 40 + (row % 2) * 20 + random.uniform(-3, 3)
        y = 512 + row * 31 + random.uniform(-3, 3)
        # distance from the eye, measured on the eye's own tilted ellipse (1.0 is its edge)
        u, v = x - 533, y - 560
        c, sn = math.cos(math.radians(-14)), math.sin(math.radians(-14))
        uu, vv = u * c + v * sn, -u * sn + v * c
        e = math.hypot(uu / 336, vv / 122)
        d = e * 200
        if e < 1.12: continue
        if not (40 < x < 1000 and 40 < y < 1000): continue
        size = min(64, 17 + 24 * (e - 1.1) + random.uniform(-2, 2))
        ang = math.degrees(math.atan2(y - CY, x - CX)) * 0.25 - 12
        scales.append((y, x, size, ang, d))
scales.sort()
add('<g filter="url(#sh)">')
for y, x, s, a, d in scales:
    w, h = s * 1.05, s * 0.82
    dark = random.random() < 0.18
    p = f'M{-w} 0 C {-w*0.85} {-h*1.05}, {w*0.55} {-h*1.1}, {w} 0 C {w*0.55} {h*0.95}, {-w*0.85} {h}, {-w} 0 Z'
    add(f'<g transform="translate({x:.1f} {y:.1f}) rotate({a:.1f})"><path d="{p}" fill="url(#{"scDark" if dark else "sc"})" stroke="#010603" stroke-width="3"/>'
        f'<path d="M{-w*0.6:.1f} {-h*0.1:.1f} L {w*0.7:.1f} {-h*0.02:.1f}" stroke="#a6f7c0" stroke-opacity="0.32" stroke-width="2.4" stroke-linecap="round"/>'
        f'<path d="M{-w*0.8:.1f} {-h*0.55:.1f} C {-w*0.3:.1f} {-h*0.95:.1f}, {w*0.3:.1f} {-h*0.95:.1f}, {w*0.75:.1f} {-h*0.45:.1f}" stroke="#c4ffd5" stroke-opacity="0.22" stroke-width="2" fill="none"/></g>')
add('</g>')
add('<rect x="100" y="100" width="824" height="824" fill="#000" filter="url(#grain)" opacity="0.6"/>')
add(f'<ellipse cx="{CX}" cy="{CY}" rx="420" ry="300" fill="url(#redGlow)"/>')
# socket and eye
add('<path d="M178 622 C 320 500, 520 420, 690 400 C 780 392, 850 412, 892 452 C 846 612, 690 724, 496 730 C 360 732, 262 700, 178 622 Z" fill="#000" filter="url(#blur14)"/>')
add('<g clip-path="url(#eyeClip)">')
add('<rect x="200" y="380" width="680" height="330" fill="#0d0103"/>')
add(f'<circle cx="{CX}" cy="{CY}" r="240" fill="url(#iris)"/>')
# radial iris fibres
for i in range(220):
    t = i / 360 * 2 * math.pi + random.uniform(-0.01, 0.01)
    r1 = random.uniform(40, 110); r2 = random.uniform(120, 236)
    col = random.choice(['#ff8a5c', '#ff3b3b', '#5a0410', '#2a0207', '#ffb38a'])
    op = random.uniform(0.06, 0.26)
    add(f'<line x1="{CX + r1*math.cos(t):.1f}" y1="{CY + r1*math.sin(t):.1f}" x2="{CX + r2*math.cos(t):.1f}" y2="{CY + r2*math.sin(t):.1f}" stroke="{col}" stroke-opacity="{op:.2f}" stroke-width="{random.uniform(1,3.2):.1f}"/>')
for i in range(46):
    t = random.uniform(0, 2*math.pi); r = random.uniform(70, 215)
    add(f'<ellipse cx="{CX + r*math.cos(t):.1f}" cy="{CY + r*math.sin(t):.1f}" rx="{random.uniform(5,16):.1f}" ry="{random.uniform(3,8):.1f}" transform="rotate({math.degrees(t):.0f} {CX + r*math.cos(t):.1f} {CY + r*math.sin(t):.1f})" fill="#2a0207" opacity="{random.uniform(0.25,0.6):.2f}"/>')
add(f'<circle cx="{CX}" cy="{CY}" r="240" fill="#3a0308" filter="url(#irisTex)" opacity="0.55"/>')
add(f'<circle cx="{CX}" cy="{CY}" r="238" fill="none" stroke="#050001" stroke-width="30" opacity="0.85"/>')
add(f'<circle cx="{CX}" cy="{CY}" r="96" fill="none" stroke="#ffc49a" stroke-opacity="0.18" stroke-width="18" filter="url(#blur6)"/>')
# cursor pupil
add(f'<rect x="{CX-21}" y="{CY-178}" width="42" height="356" rx="12" fill="#3dff7a" opacity="0.55" filter="url(#glow)"/>')
add(f'<rect x="{CX-21}" y="{CY-178}" width="42" height="356" rx="12" fill="#000"/>')
add(f'<rect x="{CX-21}" y="{CY-178}" width="42" height="356" rx="12" fill="none" stroke="#6dffa0" stroke-opacity="0.7" stroke-width="2.5"/>')
# brow shadow, wet highlights
add('<path d="M200 380 L 880 380 L 880 520 C 720 486, 460 520, 200 650 Z" fill="url(#browShade)"/>')
add('<ellipse cx="660" cy="612" rx="60" ry="13" fill="#fff" opacity="0.14" transform="rotate(-20 660 612)"/>')
add('<path d="M600 498 q 26 -14 52 -6" stroke="#fff" stroke-opacity="0.85" stroke-width="7" stroke-linecap="round" fill="none"/>')
add('<circle cx="672" cy="500" r="5" fill="#fff" opacity="0.9"/>')
add('</g>')
add('<use href="#eyeShape" fill="none" stroke="#010402" stroke-width="14"/>')
add('<path d="M226 604 C 340 526, 524 462, 680 440 C 752 430, 810 440, 846 460" fill="none" stroke="#ff3d46" stroke-opacity="0.5" stroke-width="3"/>')
# the overhang: a hard dark lid line and a soft shadow on the scales above it
add('<path d="M150 600 C 320 470, 540 396, 700 380 C 800 372, 880 396, 950 440 L 950 470 C 880 440, 800 420, 700 426 C 530 440, 340 516, 196 640 Z" fill="#000" opacity="0.75" filter="url(#blur14)"/>')
add('<path d="M196 616 C 330 516, 520 446, 682 424 C 764 414, 826 428, 868 454" fill="none" stroke="#000" stroke-width="22" stroke-linecap="round"/>')
add('<path d="M190 606 C 326 502, 518 432, 682 410 C 766 400, 830 414, 874 442" fill="none" stroke="#7fe39d" stroke-opacity="0.35" stroke-width="4" stroke-linecap="round"/>')
add('<rect x="100" y="100" width="824" height="824" fill="url(#vig)"/>')
add('</g>')
add('<rect x="101.5" y="101.5" width="821" height="821" rx="185" fill="none" stroke="#3ddc84" stroke-opacity="0.18" stroke-width="3"/>')
add('</svg>')
open('b-eye-v7.svg', 'w').write('\n'.join(out))
