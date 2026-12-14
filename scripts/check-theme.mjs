// Contrast & semantic token verification script (Section 12.6 #5)
function luminance(r, g, b) {
  const a = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function contrast(rgb1, rgb2) {
  const l1 = luminance(...rgb1);
  const l2 = luminance(...rgb2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const themes = {
  midnight: {
    surface: [21, 31, 51],
    input: [15, 23, 42],
    fg: [241, 245, 249],
    fgMuted: [148, 163, 184],
    fgPlaceholder: [131, 145, 167],
    link: [96, 165, 250],
    primaryFrom: [37, 99, 235],
    primaryTo: [79, 70, 229],
  },
  daylight: {
    surface: [255, 255, 255],
    input: [255, 255, 255],
    fg: [15, 23, 42],
    fgMuted: [71, 85, 105],
    fgPlaceholder: [100, 116, 139],
    link: [29, 78, 216],
    primaryFrom: [37, 99, 235],
    primaryTo: [79, 70, 229],
  },
};

let failed = false;
for (const [name, t] of Object.entries(themes)) {
  const pairs = [
    ['fg on surface', t.fg, t.surface],
    ['fgMuted on surface', t.fgMuted, t.surface],
    ['fgPlaceholder on input', t.fgPlaceholder, t.input],
    ['link on surface', t.link, t.surface],
    ['white on primaryFrom', [255, 255, 255], t.primaryFrom],
    ['white on primaryTo', [255, 255, 255], t.primaryTo],
  ];
  for (const [label, c1, c2] of pairs) {
    const ratio = contrast(c1, c2);
    const ok = ratio >= 4.5;
    if (!ok) failed = true;
    console.log(`[${name}] ${label}: ${ratio.toFixed(2)}:1 (${ok ? 'PASS' : 'FAIL'})`);
  }
}

if (failed) {
  process.exit(1);
}
console.log('ALL_CONTRAST_CHECKS_PASSED');
