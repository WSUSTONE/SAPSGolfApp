import React, { createContext, useContext, ReactNode } from 'react';

interface LayoutContextType {
  onMenuClick?: () => void;
}

const LayoutContext = createContext<LayoutContextType>({});

export const useLayout = () => useContext(LayoutContext);

interface LayoutProviderProps {
  children: ReactNode;
  onMenuClick?: () => void;
}

export const LayoutProvider: React.FC<LayoutProviderProps> = ({ children, onMenuClick }) => {
  return (
    <LayoutContext.Provider value={{ onMenuClick }}>
      {children}
    </LayoutContext.Provider>
  );
};
