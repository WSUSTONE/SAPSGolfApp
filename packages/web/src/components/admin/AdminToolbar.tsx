import React from 'react';
import { AppBar, Toolbar, Typography, Button, IconButton, Box } from '@mui/material';
import { Refresh as RefreshIcon, Add as AddIcon } from '@mui/icons-material';

interface AdminToolbarProps {
  title: string;
  onRefresh: () => void;
  onAddNew?: () => void;
  addButtonLabel?: string;
}

export const AdminToolbar: React.FC<AdminToolbarProps> = ({
  title,
  onRefresh,
  onAddNew,
  addButtonLabel = 'Add New'
}) => {
  return (
    <AppBar position="static" color="default" elevation={0} sx={{ mb: 3 }}>
      <Toolbar>
        <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
          {title}
        </Typography>
        <Box>
          <IconButton 
            color="inherit" 
            onClick={onRefresh}
            aria-label="refresh data"
            sx={{ mr: 1 }}
          >
            <RefreshIcon />
          </IconButton>
          {onAddNew && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={onAddNew}
            >
              {addButtonLabel}
            </Button>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default AdminToolbar;
