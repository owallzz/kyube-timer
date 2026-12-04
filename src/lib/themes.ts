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
    name: 'Graphite',
    description: 'Flat graphite with teal focus',
    mode: 'dark',
    swatches: ['#0b0d11', '#151920', '#2dd4bf'],
    themeColor: '#0b0d11',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Deep sapphire night with electric sky',
    mode: 'dark',
    swatches: ['#070b15', '#0f172a', '#38bdf8'],
    themeColor: '#070b15',
  },
  {
    id: 'oled',
    name: 'OLED Pitch',
    description: 'True black canvas with warm amber accent',
    mode: 'dark',
    swatches: ['#000000', '#0c0c0f', '#f59e0b'],
    themeColor: '#000000',
  },
  {
    id: 'emerald',
    name: 'Emerald Lab',
    description: 'Dark pine carbon with emerald accent',
    mode: 'dark',
    swatches: ['#060e0b', '#0f1d18', '#10b981'],
    themeColor: '#060e0b',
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
    swatches: ['#f7f3eb', '#fffdf8', '#b45309'],
    themeColor: '#f7f3eb',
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
