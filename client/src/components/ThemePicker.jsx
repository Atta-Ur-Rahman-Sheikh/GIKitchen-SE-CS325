import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from './ui.jsx';

const KEY = 'gikitchen:theme';
const themes = [
  { id: 'chai', name: 'Chai Biscuit', sprite: 'tea' },
  { id: 'pista', name: 'Pista Kulfi', sprite: 'kulfi' },
  { id: 'mango', name: 'Mango Lassi', sprite: 'mangoLassi' },
  { id: 'berry', name: 'Strawberry Matcha', sprite: 'strawberryMatcha' },
  { id: 'blueberry', name: 'Blueberry Pie', sprite: 'blueberryPie' },
  { id: 'cocoa', name: 'Dark Chocolate', sprite: 'chocolate' },
];
const findTheme = (id) => themes.find((t) => t.id === id) || themes[0];

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => findTheme(document.documentElement.dataset.theme));
  const [temporary, setTemporary] = useState(false);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    const tint = document.querySelector('meta[name="theme-color"]');
    if (tint) tint.content = getComputedStyle(root).getPropertyValue('--bg').trim();
  }, [theme]);

  useEffect(() => {
    function sync(event) {
      if (event.key === KEY || event.key === null) setTheme(findTheme(event.newValue));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function choose(next) {
    setTheme(next);
    try {
      localStorage.setItem(KEY, next.id);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }

  return <ThemeContext.Provider value={{ theme, temporary, choose }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext).theme;
}

export function ThemeButton({ onClick }) {
  const theme = useTheme();
  return (
    <button type="button" className="theme-trigger" aria-haspopup="dialog" onClick={onClick} data-initial-focus>
      <Sprite name="palette" size={24} />
      <b>Change theme</b>
      <span className="muted">{theme.name}</span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

export default function ThemePicker({ onClose }) {
  const { theme, temporary, choose } = useContext(ThemeContext);
  return (
    <Modal label="Choose theme" onClose={onClose}>
      <h2>Choose theme</h2>
      <div className="theme-picker">
        {themes.map((t) => (
          <button type="button" className="theme-option" data-theme={t.id} key={t.id}
            aria-pressed={theme === t} data-initial-focus={theme === t || undefined} onClick={() => choose(t)}>
            <Sprite name={t.sprite} size={44} />
            <b>{t.name}</b>
            <span className="theme-strip" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            {theme === t && <span className="theme-check"><Sprite name="check" size={22} /></span>}
          </button>
        ))}
      </div>
      <div className="theme-actions">
        <span className="muted" role="status">{temporary ? 'Only active until you reload' : 'Saved on this device'}</span>
        <button className="btn" type="button" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
