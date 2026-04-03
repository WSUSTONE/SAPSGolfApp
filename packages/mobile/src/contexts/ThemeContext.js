import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes } from '../styles/themes';

const STORAGE_KEY = '@saps_theme';

const ThemeContext = createContext({
  themeName: 'light',
  setTheme: () => {},
  colors: themes.light.colors,
  isDark: false,
});

export const ThemeProvider = ({ children }) => {
  const [themeName, setThemeName] = useState('light');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(stored => {
      if (stored && stored in themes) {
        setThemeName(stored);
      }
    });
  }, []);

  const setTheme = (name) => {
    setThemeName(name);
    AsyncStorage.setItem(STORAGE_KEY, name);
  };

  return (
    <ThemeContext.Provider value={{
      themeName,
      setTheme,
      colors: themes[themeName].colors,
      isDark: themes[themeName].isDark,
    }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
