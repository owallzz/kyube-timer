import type { ThemeId } from '../types';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  description: string;
  mode: 'dark' | 'light';
  swatches: [string, string, string]; // bg, surface, accent
  themeColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Studio dark slate with violet precision',
    mode: 'dark',
    swatches: ['#0b0d12', '#141824', '#8b5cf6'],
    themeColor: '#0b0d12',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Deep sapphire night with electric sky',
    mode: 'dark',
    swatches: ['#070b14', '#10182b', '#38bdf8'],
    themeColor: '#070b14',
  },
  {
    id: 'oled',
    name: 'OLED Pitch',
    description: 'True black canvas with warm amber glow',
    mode: 'dark',
    swatches: ['#000000', '#0e0e11', '#f59e0b'],
    themeColor: '#000000',
  },
  {
    id: 'emerald',
    name: 'Emerald Lab',
    description: 'Dark pine carbon with emerald accent',
    mode: 'dark',
    swatches: ['#07100d', '#101d19', '#10b981'],
    themeColor: '#07100d',
  },
  {
    id: 'nordic',
    name: 'Nordic Light',
    description: 'Crisp frost daylight with indigo clarity',
    mode: 'light',
    swatches: ['#f4f6fa', '#ffffff', '#4f46e5'],
    themeColor: '#f4f6fa',
  },
  {
    id: 'paper',
    name: 'Warm Paper',
    description: 'Soft sunlit parchment with amber ink',
    mode: 'light',
    swatches: ['#f8f5ef', '#fffdf9', '#d97706'],
    themeColor: '#f8f5ef',
  },
];

export function applyThemeToDocument(themeId: ThemeId) {
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.classList.toggle('dark', theme.mode === 'dark');

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme.themeColor);
  }
}
