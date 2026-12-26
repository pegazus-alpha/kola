import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'auto' | 'light' | 'dark';
const KEY = 'kola-theme';
const dark = () => matchMedia('(prefers-color-scheme: dark)');

function apply(theme: Theme) {
  const isDark = theme === 'dark' || (theme === 'auto' && dark().matches);
  document.documentElement.classList.toggle('dark', isDark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#141413' : '#FECA02');
}

const ThemeContext = createContext<{ theme: Theme; setTheme: (t: Theme) => void }>({ theme: 'auto', setTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) as Theme | null) ?? 'auto');
  useEffect(() => {
    apply(theme);
    localStorage.setItem(KEY, theme);
    const mq = dark();
    const onChange = () => apply(theme);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
