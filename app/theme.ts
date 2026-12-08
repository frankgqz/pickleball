export type Theme = 'wood' | 'night' | 'bubble' | 'onsen' | 'onigiri'

// ============================================
// Tier 1 — PRIMITIVES: the only typed colors.
// Each theme defines exactly these 7; every
// semantic value below derives from them.
// ============================================
export interface ThemePrimitives {
  bg: string       // page background
  panel: string  // panels, cards
  text: string     // primary text
  subtext: string    // subtext; borders derive from this + alpha
  accent: string   // primary highlight (buttons start)
  accent2: string  // secondary highlight (buttons end)
  sparkle: string  // glow / particles / vibrancy
}

// ============================================
// Tier 2 — SEMANTIC (derived; same for all themes)
// ============================================
export interface ThemeColors {
  primitives: ThemePrimitives
  // core colors
  bg: string
  text: string
  subtext: string
  accent: string
  glow: string
  buttonStart: string
  buttonEnd: string
  buttonText: string // the label ON the fill (contrast-derived)
  buttonShadow: string
  buttonShadowPressed: string
  // Tier 3 — interactive ladder (mirror of theme.css; per-theme voices live in CSS)
  motionFast: string
  motionBase: string
  motionEase: string
  error: string
  disabledOpacity: number
  focusRing: string
  hoverShadow: string
  panel: string
  particleHues?: { hue: [number, number]; sat: [number, number] }[];

  // typography
  fontFamily: string
  fontFamilyHeading: string
  fontWeightBody: number
  fontWeightHeading: number
  fontSizeBase: string
  fontSizeHeading: string
  headingTracking: string
  bodyTracking: string
  // radius
  radiusButton: string
  radiusCard: string
  radiusInput: string
  radiusPill: string
  // shadows
  shadowCard: string
  shadowModal: string
  shadowDropdown: string
}

const SANS = '"Inter", var(--font-geist-sans, system-ui), sans-serif'
const MONO = '"JetBrains Mono", var(--font-geist-mono, ui-monospace), monospace'
const FREDERICKA = '"Fredericka the Great", Georgia, serif'
const CAUSE = '"Cause", ui-rounded, "Segoe Sans", system-ui, sans-serif'
const PLAYWRITE = '"Playwrite NG Modern", cursive'
const FRAUNCES = '"Fraunces", Georgia, serif'
const DMSANS = '"DM Sans", ui-sans-serif, system-ui, sans-serif'
const BELLOTA = '"Bellota", ui-rounded, sans-serif'
const SHANTELL = '"Shantell Sans", ui-rounded, cursive'
const SOURCESANS3 = '"Source Sans 3", ui-sans-serif, system-ui, sans-serif'

// Single source of truth for the font FILE loading. The font names below are
// just strings — the browser needs the files too. Consumers render this as a
// <link> in their layout head (Turbopack strips the theme.css @import — see
// AGENTS.md); theme.css keeps the same URL as its @import for vite consumers.
export const googleFontsUrl = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Fredericka+the+Great&family=Bellota:wght@300;400;700&family=Shantell+Sans:ital,wght@0,300..800;1,300..800&family=Source+Sans+3:ital,wght@0,200..900;1,200..900&display=block'
const SERIF = '"Fraunces", Georgia, "Times New Roman", serif'

// relative luminance (the on-accent label law: a dark fill takes the
// LIGHTER of text/bg as its label, a light fill the darker — Frank
// 2026-11-24: ink's dark pill ate the dark label = "fix the we're on button")
function relLum(color: string): number {
  let r = 0, g = 0, b = 0
  if (color.startsWith('hsl')) {
    const m = color.match(/hsla?\(\s*([-.\d]+)\s*,\s*([-.\d]+)%\s*,\s*([-.\d]+)%/)
    if (m) {
      const hue = ((+m[1] % 360) + 360) % 360, sat = +m[2] / 100, lig = +m[3] / 100
      const c = (1 - Math.abs(2 * lig - 1)) * sat
      const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
      const base = lig - c / 2
      const t2 = hue / 60
      const rgb = t2 < 1 ? [c, x, 0] : t2 < 2 ? [x, c, 0] : t2 < 3 ? [0, c, x] : t2 < 4 ? [0, x, c] : t2 < 5 ? [x, 0, c] : [c, 0, x]
      r = rgb[0] + base; g = rgb[1] + base; b = rgb[2] + base
    }
  } else {
    const h = color.replace('#', '')
    r = parseInt(h.slice(0, 2), 16) / 255
    g = parseInt(h.slice(2, 4), 16) / 255
    b = parseInt(h.slice(4, 6), 16) / 255
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function hexA(color: string, alpha: number): string {
  if (color.startsWith('hsl')) {
    const m = color.match(/hsla?\(\s*([-.\d]+)\s*,\s*([-.\d]+)%\s*,\s*([-.\d]+)%/)
    if (m) {
      const hue = ((+m[1] % 360) + 360) % 360
      const sat = +m[2] / 100
      const lig = +m[3] / 100
      const c = (1 - Math.abs(2 * lig - 1)) * sat
      const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
      const base = lig - c / 2
      const t = hue / 60
      const rgb: [number, number, number] =
        t < 1 ? [c, x, 0] : t < 2 ? [x, c, 0] : t < 3 ? [0, c, x] :
        t < 4 ? [0, x, c] : t < 5 ? [x, 0, c] : [c, 0, x]
      return `rgba(${Math.round((rgb[0] + base) * 255)}, ${Math.round((rgb[1] + base) * 255)}, ${Math.round((rgb[2] + base) * 255)}, ${alpha})`
    }
  }
  const h = color.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

interface ThemeSpec {
  primitives: ThemePrimitives
  particleHues?: ThemeColors['particleHues']
  fontFamily?: string
  fontFamilyHeading?: string
  radiusButton: string
  radiusCard: string
  radiusInput: string
  shadowStrength?: number   // 0-1, how heavy the neutral shadows are
}

function make(t: ThemeSpec): ThemeColors {
  const p = t.primitives
  const s = t.shadowStrength ?? 0.4
  const body = t.fontFamily ?? SANS
  return {
    primitives: p,
    // derived core colors
    bg: p.bg,
    text: p.text,
    subtext: p.subtext,
    accent: p.accent,
    panel: p.panel,
    glow: `radial-gradient(circle, ${hexA(p.sparkle, 0.14)} 0%, transparent 70%)`,
    buttonStart: p.accent,
    buttonEnd: p.accent2,
    buttonText: relLum(p.accent) < 0.45
      ? (relLum(p.text) > relLum(p.bg) ? p.text : p.bg)
      : p.text,
    buttonShadow: hexA(p.accent, 0.28),
    buttonShadowPressed: hexA(p.accent2, 0.18),
    // interactive ladder (generic derivations; theme.css carries the voices)
    motionFast: '150ms',
    motionBase: '220ms',
    motionEase: 'cubic-bezier(0.2, 0, 0, 1)',
    error: '#c4453c',
    disabledOpacity: 0.45,
    focusRing: `0 0 0 2px ${hexA(p.bg, 0.9)}, 0 0 0 5px ${p.sparkle}, 0 0 18px ${hexA(p.sparkle, 0.55)}`,
    hoverShadow: `0 0 20px ${hexA(p.sparkle, 0.55)}`,
    particleHues: t.particleHues,
    // typography
    fontFamily: body,
    fontFamilyHeading: t.fontFamilyHeading ?? body,
    fontWeightBody: 400,
    fontWeightHeading: 700,
    fontSizeBase: '16px',
    fontSizeHeading: '32px',
    headingTracking: '-0.02em',
    bodyTracking: '0',
    // radius (per-theme mood)
    radiusButton: t.radiusButton,
    radiusCard: t.radiusCard,
    radiusInput: t.radiusInput,
    radiusPill: '9999px',
    // shadows derived from bg
    shadowCard: `0 4px 12px rgba(0,0,0,${s})`,
    shadowModal: `0 12px 32px rgba(0,0,0,${s + 0.1})`,
    shadowDropdown: `0 8px 24px rgba(0,0,0,${s + 0.05})`,
  }
}

export const themes: Record<Theme, ThemeColors> = {
  // WOOD — autumn warmth
  wood: make({
    primitives: {
      bg: '#1a120b',
      panel: '#241710',
      text: '#f5e6d3',
      subtext: '#b8956a',
      accent: '#e59b4e',
      accent2: '#8ab264',
      sparkle: '#f7d268',
    },
    particleHues: [
      { hue: [15, 35],  sat: [50, 80] },
      { hue: [25, 45],  sat: [70, 90] },
      { hue: [0, 20],   sat: [65, 90] },
      { hue: [45, 70],  sat: [60, 90] },
      { hue: [80, 140], sat: [40, 80] },
    ],
    radiusButton: '10px',
    radiusCard: '14px',
    radiusInput: '6px',
    fontFamily: FREDERICKA,
    fontFamilyHeading: FREDERICKA,
    shadowStrength: 0.4,
  }),

  // NIGHT — metal / cyberpunk, JetBrains Mono, neon orange + green
  night: make({
    primitives: {
      bg: '#131316',
      panel: '#1C1F24',
      text: '#f1f4f8',
      subtext: '#959AA3',
      accent: 'hsl(225, 70%, 48%)',
      accent2: '#FF6A1F',
      sparkle: '#2EE66B',
    },
    particleHues: [
      { hue: [15, 35], sat: [85, 100] },
      { hue: [120, 150], sat: [75, 95] },
      { hue: [35, 55], sat: [80, 100] },
      { hue: [100, 135], sat: [70, 95] },
    ],
    fontFamily: MONO,
    fontFamilyHeading: MONO,
    radiusButton: '6px',
    radiusCard: '8px',
    radiusInput: '4px',
    shadowStrength: 0.6,
  }),

  // BUBBLE — pastel blue/pink, rainbow particles, rounded
  bubble: make({
    primitives: {
      bg: '#EAF6FF',
      panel: '#ffffff',
      text: '#2E4A6B',
      subtext: '#7FA8D6',
      accent: '#8ED0FF',
      accent2: '#FF7A9E',
      sparkle: '#C5B6F5',
    },
    particleHues: [
      { hue: [330, 360], sat: [60, 85] },
      { hue: [0, 40], sat: [65, 90] },
      { hue: [160, 200], sat: [45, 70] },
      { hue: [260, 290], sat: [50, 80] },
      { hue: [200, 235], sat: [55, 85] },
    ],
    fontFamily: SHANTELL,
    fontFamilyHeading: SHANTELL,
    radiusButton: '20px',
    radiusCard: '24px',
    radiusInput: '12px',
    shadowStrength: 0.12,
  }),

  // ONSEN STONE — wet stone, cedar, moss, steam; Fraunces + DM Sans
  onsen: make({
    primitives: {
      bg: 'hsl(150, 16%, 92%)',
      panel: 'hsl(155, 27%, 99%)',
      text: 'hsl(152, 12%, 15%)',
      subtext: 'hsl(158, 15%, 35%)',
      accent: 'hsl(161, 58%, 45%)',
      accent2: 'hsl(230, 64%, 74%)',
      sparkle: 'hsl(184, 70%, 67%)',
    },
    particleHues: [
      { hue: [80, 130], sat: [8, 22] },   // moss
      { hue: [20, 40],  sat: [18, 38] },  // cedar
      { hue: [160, 190], sat: [6, 16] },  // steam
    ],
    fontFamily: BELLOTA,
    fontFamilyHeading: BELLOTA, // one font for everything — Frank's pick
    radiusButton: '12px',
    radiusCard: '16px',
    radiusInput: '6px',
    shadowStrength: 0.12,
  }),
  // ONIGIRI — black & white, the serious one (the rice ball 🍙; key
  // renamed from ink at Frank's call 2026-11-24) ("apple themey kinda", Frank
  // 2026-11-24): pure white ground, near-black text, zero hue. The highlight
  // law INVERTS on a light ground — sparkle = pure ink = the glow/focus
  // burns black against the white. Source Sans 3 (Frank's pick 2026-11-24;
  // was Libre Franklin "for now" — swapping = one edit here + the URL).
  onigiri: make({
    primitives: {
      bg: '#FFFFFF',
      panel: '#F5F5F7',
      text: '#3A3A3C',
      subtext: '#8E8E93',
      accent: '#48484A',
      accent2: '#A1A1A6',
      sparkle: '#2C2C2E',
    },
    particleHues: [
      { hue: [0, 0], sat: [0, 0] },   // mono: no hue, all value
    ],
    fontFamily: SOURCESANS3,
    fontFamilyHeading: SOURCESANS3,
    radiusButton: '12px',
    radiusCard: '16px',
    radiusInput: '8px',
    shadowStrength: 0.08,
  }),
}

export const themeOrder: Theme[] = ['wood', 'night', 'bubble', 'onsen', 'onigiri']
