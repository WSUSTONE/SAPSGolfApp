import React from 'react';
import { useAuth } from '../../contexts/AuthContext';

interface AdminModeToggleProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const AdminModeToggle: React.FC<AdminModeToggleProps> = ({ 
  className = '', 
  size = 'md' 
}) => {
  const { isAdmin, adminModeEnabled, toggleAdminMode } = useAuth();

  // Only show toggle if user has admin privileges
  if (!isAdmin) return null;

  const sizeConfig = {
    xs: { width: '64px', fontSize: '12px', padding: '2px 6px' },
    sm: { width: '80px', fontSize: '12px', padding: '4px 8px' },
    md: { width: '96px', fontSize: '14px', padding: '6px 12px' },
    lg: { width: '112px', fontSize: '16px', padding: '8px 16px' }
  };

  const currentSize = sizeConfig[size];

  const buttonClasses = `
    inline-flex items-center justify-center gap-1 rounded-full font-medium transition-colors duration-200
    ${adminModeEnabled 
      ? 'bg-red-100 text-red-700 border-2 border-red-300 hover:bg-red-200' 
      : 'bg-gray-100 text-gray-600 border-2 border-gray-300 hover:bg-gray-200'
    }
    ${className}
  `.trim();

  return (
    <button
      onClick={toggleAdminMode}
      className={buttonClasses}
      style={{
        width: currentSize.width,
        fontSize: currentSize.fontSize,
        padding: currentSize.padding,
        minWidth: currentSize.width, // Ensure minimum width
        maxWidth: currentSize.width  // Prevent growth
      }}
      title={adminModeEnabled ? 'Switch to Regular Mode' : 'Switch to Admin Mode'}
    >
      {/* Admin icon */}
      <svg 
        className={size === 'xs' ? 'w-2.5 h-2.5' : size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} 
        fill="currentColor" 
        viewBox="0 0 20 20"
      >
        <path 
          fillRule="evenodd" 
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" 
          clipRule="evenodd" 
        />
      </svg>
      
      {/* Status indicator */}
      <div className={`w-2 h-2 rounded-full ${adminModeEnabled ? 'bg-red-500' : 'bg-gray-400'}`} />
      
      {/* Label */}
      <span>
        {adminModeEnabled ? 'Admin' : 'User'}
      </span>
    </button>
  );
};

export default AdminModeToggle;
