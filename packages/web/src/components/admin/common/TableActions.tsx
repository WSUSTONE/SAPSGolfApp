import React from 'react';
import {
  Box,
  IconButton,
  Button,
  Tooltip,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';

export interface TableAction {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  color?: 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success';
  disabled?: boolean;
  variant?: 'icon' | 'button'; // Force specific variant
}

interface TableActionsProps {
  actions: TableAction[];
  size?: 'small' | 'medium' | 'large';
  orientation?: 'horizontal' | 'vertical';
}

const TableActions: React.FC<TableActionsProps> = ({
  actions,
  size = 'medium',
  orientation = 'horizontal',
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  // On mobile, use buttons for better touch targets
  // On desktop, use icon buttons for space efficiency
  const shouldUseButtons = isMobile || orientation === 'vertical';

  const getButtonSize = () => {
    if (shouldUseButtons) {
      return size === 'small' ? 'small' : 'medium';
    }
    return size;
  };

  const renderAction = (action: TableAction, index: number) => {
    const key = `action-${index}`;
    const buttonSize = getButtonSize();
    
    // Force button variant if specified
    const useButton = action.variant === 'button' || (action.variant !== 'icon' && shouldUseButtons);

    if (useButton) {
      return (
        <Button
          key={key}
          variant="outlined"
          size={buttonSize}
          startIcon={action.icon}
          onClick={action.onClick}
          color={action.color}
          disabled={action.disabled}
          sx={{
            minWidth: isMobile ? '100px' : 'auto',
            minHeight: isMobile ? '44px' : 'auto', // Minimum touch target
          }}
        >
          {action.label}
        </Button>
      );
    }

    return (
      <Tooltip key={key} title={action.label}>
        <span>
          <IconButton
            size={buttonSize}
            onClick={action.onClick}
            color={action.color}
            disabled={action.disabled}
            sx={{
              minWidth: isMobile ? '44px' : 'auto',
              minHeight: isMobile ? '44px' : 'auto', // Minimum touch target
            }}
          >
            {action.icon}
          </IconButton>
        </span>
      </Tooltip>
    );
  };

  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        alignItems: orientation === 'vertical' ? 'stretch' : 'center',
        flexWrap: isMobile ? 'wrap' : 'nowrap',
      }}
    >
      {actions.map(renderAction)}
    </Box>
  );
};

// Predefined common actions for convenience
export const createEditAction = (onClick: () => void, disabled?: boolean): TableAction => ({
  icon: <EditIcon />,
  label: 'Edit',
  onClick,
  color: 'primary',
  disabled,
});

export const createDeleteAction = (onClick: () => void, disabled?: boolean): TableAction => ({
  icon: <DeleteIcon />,
  label: 'Delete',
  onClick,
  color: 'error',
  disabled,
});

export const createViewAction = (onClick: () => void, disabled?: boolean): TableAction => ({
  icon: <ViewIcon />,
  label: 'View',
  onClick,
  color: 'primary',
  disabled,
});

export default TableActions;
