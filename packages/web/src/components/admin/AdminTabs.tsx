import React from 'react';
import { Tabs, Tab, Box } from '@mui/material';

interface AdminTabsProps {
  tabValue: number;
  onTabChange: (event: React.SyntheticEvent, newValue: number) => void;
}

export const AdminTabs: React.FC<AdminTabsProps> = ({ tabValue, onTabChange }) => {
  return (
    <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
      <Tabs 
        value={tabValue} 
        onChange={onTabChange} 
        aria-label="admin navigation tabs"
        variant="scrollable"
        scrollButtons="auto"
      >
        <Tab label="Dashboard" />
        <Tab label="Users" />
        <Tab label="Courses" />
        <Tab label="Rounds" />
        <Tab label="Messages" />
        <Tab label="Settings" />
        <Tab label="Test Data" />
      </Tabs>
    </Box>
  );
};

export default AdminTabs;
