import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AppTheme = 'dark' | 'light';
export type DarkContrastMode = 'balanced' | 'comfort' | 'oled';

export interface DarkContrastMeta {
  id: DarkContrastMode;
  label: string;
  shortLabel: string;
  description: string;
  metaThemeColor: string;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
  previewText: string;
}

export const DARK_CONTRAST_MODES: readonly DarkContrastMeta[] = [
  {
    id: 'balanced',
    label: 'تباين متوازن',
    shortLabel: 'متوازن',
    description: 'تباين واضح وألوان زاهية للاستخدام اليومي العام',
    metaThemeColor: '#07070A',
    previewBg: '#07070A',
    previewSurface: '#14141C',
    previewAccent: '#2DD4BF',
    previewText: '#FFFFFF',
  },
  {
    id: 'comfort',
    label: 'مريح للعين',
    shortLabel: 'مريح للعين',
    description: 'أبيض دافئ مخفف وخلفيات هادئة تقلل إجهاد السهر الطويل',
    metaThemeColor: '#101116',
    previewBg: '#101116',
    previewSurface: '#1B1D26',
    previewAccent: '#58BCAE',
    previewText: '#E6E0D4',
  },
  {
    id: 'oled',
    label: 'ليلي عميق',
    shortLabel: 'ليلي عميق',
    description: 'سواد خافت وتوهج منخفض جداً لغرف الظلام التام',
    metaThemeColor: '#020204',
    previewBg: '#020204',
    previewSurface: '#0B0C10',
    previewAccent: '#C9A45A',
    previewText: '#CFCAC0',
  },
];

const THEME_STORAGE_KEY = 'fff_theme';
const CONTRAST_STORAGE_KEY = 'fff_dark_contrast';
const VOICE_NIGHT_COMFORT_KEY = 'fff_voice_night_comfort';

function getInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'dark';
}

function getInitialDarkContrast(): DarkContrastMode {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const saved = window.localStorage.getItem(CONTRAST_STORAGE_KEY);
    if (saved === 'balanced' || saved === 'comfort' || saved === 'oled') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'balanced';
}

function getInitialVoiceNightComfort(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(VOICE_NIGHT_COMFORT_KEY) === 'true';
  } catch {
    return false;
  }
}

function applyAppearanceToDom(
  theme: AppTheme,
  darkContrast: DarkContrastMode,
  voiceNightComfort: boolean
) {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  root.dataset.theme = theme;
  root.dataset.darkContrast = darkContrast;
  root.dataset.voiceNightComfort = voiceNightComfort ? 'on' : 'off';

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    if (theme === 'light') {
      meta.setAttribute('content', '#F5F3EE');
    } else {
      const modeMeta =
        DARK_CONTRAST_MODES.find((m) => m.id === darkContrast) || DARK_CONTRAST_MODES[0];
      meta.setAttribute('content', modeMeta.metaThemeColor);
    }
  }
}

function runWithSmoothTransition(applyFn: () => void) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    applyFn();
    return;
  }
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    applyFn();
    return;
  }

  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => unknown;
  };
  if (typeof docWithVT.startViewTransition === 'function') {
    try {
      docWithVT.startViewTransition(applyFn);
      return;
    } catch {
      // fallback to CSS transition class
    }
  }

  const root = document.documentElement;
  root.classList.add('theme-transitioning');
  applyFn();
  window.setTimeout(() => {
    root.classList.remove('theme-transitioning');
  }, 320);
}

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  darkContrast: DarkContrastMode;
  voiceNightComfort: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  setDarkContrast: (next: DarkContrastMode) => void;
  setVoiceNightComfort: (next: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  isDark: true,
  darkContrast: 'balanced',
  voiceNightComfort: false,
  setTheme: () => {},
  toggleTheme: () => {},
  setDarkContrast: () => {},
  setVoiceNightComfort: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(() => getInitialTheme());
  const [darkContrast, setDarkContrastState] = useState<DarkContrastMode>(() =>
    getInitialDarkContrast()
  );
  const [voiceNightComfort, setVoiceNightComfortState] = useState<boolean>(() =>
    getInitialVoiceNightComfort()
  );

  useEffect(() => {
    applyAppearanceToDom(theme, darkContrast, voiceNightComfort);
  }, [theme, darkContrast, voiceNightComfort]);

  const setTheme = useCallback(
    (next: AppTheme) => {
      setThemeState((prev) => {
        if (prev === next) return prev;
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // ignore storage restrictions
        }
        runWithSmoothTransition(() =>
          applyAppearanceToDom(next, darkContrast, voiceNightComfort)
        );
        return next;
      });
    },
    [darkContrast, voiceNightComfort]
  );

  const setDarkContrast = useCallback(
    (next: DarkContrastMode) => {
      setDarkContrastState((prev) => {
        if (prev === next) return prev;
        try {
          window.localStorage.setItem(CONTRAST_STORAGE_KEY, next);
        } catch {
          // ignore storage restrictions
        }
        runWithSmoothTransition(() =>
          applyAppearanceToDom(theme, next, voiceNightComfort)
        );
        return next;
      });
    },
    [theme, voiceNightComfort]
  );

  const setVoiceNightComfort = useCallback(
    (next: boolean) => {
      setVoiceNightComfortState((prev) => {
        if (prev === next) return prev;
        try {
          window.localStorage.setItem(VOICE_NIGHT_COMFORT_KEY, next ? 'true' : 'false');
        } catch {
          // ignore storage restrictions
        }
        runWithSmoothTransition(() =>
          applyAppearanceToDom(theme, darkContrast, next)
        );
        return next;
      });
    },
    [theme, darkContrast]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        darkContrast,
        voiceNightComfort,
        setTheme,
        toggleTheme,
        setDarkContrast,
        setVoiceNightComfort,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
