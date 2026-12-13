/**
 * Skin for the screens under the home menu, chosen by the home background.
 * Styles are remapped by role, so each screen only wraps its StyleSheet once.
 * No imports, so it can be tested with plain Node. Not used for saved images or reports.
 */
export type Skin = {
  bg: string;
  card: string;
  chip: string;
  ink: string;
  sub: string;
  line: string;
  /** Primary buttons and links. Dark enough for white text. */
  accent: string;
  /** Replaces near-black surfaces. */
  dark: string;
  radius: number;
};

export const SKINS: Record<'postmark' | 'ripple' | 'fieldlog' | 'radio' | 'trail', Skin> = {
  postmark: { bg: '#EAEFF6', card: '#FFFFFF', chip: '#D5DEEE', ink: '#17264A', sub: '#4B5878', line: '#7F8DB3', accent: '#B92B23', dark: '#17264A', radius: 0.25 },
  ripple: { bg: '#D6E8E7', card: '#F5FBFA', chip: '#BEDAD8', ink: '#0E2A33', sub: '#3F5F66', line: '#86B0B0', accent: '#8F5400', dark: '#0E2A33', radius: 1.5 },
  fieldlog: { bg: '#EEF0EA', card: '#FFFFFF', chip: '#FFE38A', ink: '#1D2420', sub: '#56625B', line: '#B9C0B4', accent: '#1F6F50', dark: '#1D2420', radius: 0.8 },
  radio: { bg: '#DCE3FA', card: '#F9FAFF', chip: '#C3CEF5', ink: '#14213D', sub: '#465070', line: '#2449C9', accent: '#A84700', dark: '#10246E', radius: 1.2 },
  trail: { bg: '#F4EFFB', card: '#FFFFFF', chip: '#E5D9F5', ink: '#2B1B3D', sub: '#5F5273', line: '#B9A3D6', accent: '#5B2A86', dark: '#2B1B3D', radius: 1.7 },
};

export type SkinId = keyof typeof SKINS;

let active: Skin | null = null;

/** `bg` is the home background setting; the two picture backgrounds have no skin. */
export function setActiveSkin(bg: string): void {
  active = (SKINS as Record<string, Skin>)[bg] ?? null;
}

export function getActiveSkin(): Skin | null {
  return active;
}

export function getActiveSkinId(): SkinId | null {
  return (Object.keys(SKINS) as SkinId[]).find((id) => SKINS[id] === active) ?? null;
}

type Tone = { light: number; chroma: number; red: boolean };

function toneOf(value: unknown): Tone | null {
  if (typeof value !== 'string') return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  return {
    light: 0.299 * r + 0.587 * g + 0.114 * b,
    chroma,
    red: chroma > 0.3 && r > g + 0.25 && r > b + 0.2,
  };
}

/** Slate greys carry a blue cast, so only a clear colour counts as chromatic. */
const COLOURED = 0.35;

function background(value: unknown, skin: Skin): unknown {
  const tone = toneOf(value);
  if (!tone) return value; // rgba overlays, transparent
  if (tone.light < 0.02 || tone.red) return value; // photo black, danger
  if (tone.light > 0.985) return skin.card;
  if (tone.light > 0.93 && tone.chroma < 0.05) return skin.bg;
  if (tone.light > 0.72) return skin.chip;
  if (tone.chroma >= COLOURED) return skin.accent;
  return tone.light < 0.45 ? skin.dark : skin.sub;
}

function textColour(value: unknown, skin: Skin): unknown {
  const tone = toneOf(value);
  if (!tone || tone.red) return value;
  if (tone.light > 0.55) return value; // already meant for a dark surface
  if (tone.chroma >= COLOURED) return skin.accent;
  return tone.light < 0.27 ? skin.ink : skin.sub;
}

function border(value: unknown, skin: Skin): unknown {
  const tone = toneOf(value);
  if (!tone || tone.red || tone.light < 0.02) return value;
  return tone.chroma >= COLOURED ? skin.accent : skin.line;
}

export function skinStyle<T extends object>(style: T, skin: Skin): T {
  const out: Record<string, unknown> = { ...(style as Record<string, unknown>) };
  const size = typeof out.width === 'number' ? out.width : null;
  for (const key of Object.keys(out)) {
    const value = out[key];
    if (key === 'backgroundColor') out[key] = background(value, skin);
    else if (key === 'color') out[key] = textColour(value, skin);
    else if (key.startsWith('border') && key.endsWith('Color')) out[key] = border(value, skin);
    else if (key.startsWith('border') && key.endsWith('Radius') && typeof value === 'number') {
      const circle = size !== null && value >= size / 2;
      if (!circle && value < 100) out[key] = Math.round(value * skin.radius);
    }
  }
  return out as T;
}

/** Wrap a component's styles. Without a skin every style is the original object. */
export function skinned<T extends object>(styles: T): T {
  const cache = new Map<Skin, Map<PropertyKey, unknown>>();
  return new Proxy(styles, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (!active || typeof value !== 'object' || value === null) return value;
      let mapped = cache.get(active);
      if (!mapped) {
        mapped = new Map();
        cache.set(active, mapped);
      }
      if (!mapped.has(key)) mapped.set(key, skinStyle(value, active));
      return mapped.get(key);
    },
  });
}
