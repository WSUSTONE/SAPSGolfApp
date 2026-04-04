import React from 'react';
import {
  IconButton,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { useAdminLayout } from '../../../contexts/AdminLayoutContext';
import { PageHero, PageHeroProps } from '../../common/PageHero';

interface AdminHeroProps extends Omit<PageHeroProps, 'variant' | 'menuButton' | 'showBackButton' | 'backButtonText'> {
  showReturnButton?: boolean;
  returnHref?: string;
}

const AdminHero: React.FC<AdminHeroProps> = ({
  title,
  subtitle,
  actions,
  showReturnButton = true,
  returnHref = '/',
  theme = 'green',
}) => {
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('sm'));
  const { onMenuClick } = useAdminLayout();

  // Create the menu button for mobile
  const menuButton = onMenuClick && isMobile ? (
    <IconButton
      onClick={onMenuClick}
      sx={{ 
        color: '#ffffff',
        mr: 1,
        p: 0.5
      }}
      aria-label="Open menu"
    >
      <MenuIcon />
    </IconButton>
  ) : undefined;

  return (
    <PageHero
      title={title}
      subtitle={subtitle}
      actions={actions}
      theme={theme}
      variant="hero"
      showBackButton={showReturnButton}
      backHref={returnHref}
      backButtonText="Return to App"
      menuButton={menuButton}
    />
  );
};

export default AdminHero;
