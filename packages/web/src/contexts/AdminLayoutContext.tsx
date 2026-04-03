import React, { createContext, useContext, ReactNode } from 'react';

interface AdminLayoutContextType {
  onMenuClick?: () => void;
}

const AdminLayoutContext = createContext<AdminLayoutContextType>({});

export const AdminLayoutProvider: React.FC<{
  children: ReactNode;
  onMenuClick?: () => void;
}> = ({ children, onMenuClick }) => {
  return (
    <AdminLayoutContext.Provider value={{ onMenuClick }}>
      {children}
    </AdminLayoutContext.Provider>
  );
};

export const useAdminLayout = () => useContext(AdminLayoutContext);
