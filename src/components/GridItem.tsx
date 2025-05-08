import React from 'react';
import { Grid, SxProps, Theme } from '@mui/material';

// This is a wrapper component for Grid that properly handles the 'item' prop
// to fix TypeScript errors with Material UI Grid components
interface GridItemProps {
  children: React.ReactNode;
  xs?: number | boolean;
  sm?: number | boolean;
  md?: number | boolean;
  lg?: number | boolean;
  xl?: number | boolean;
  sx?: SxProps<Theme>;
}

const GridItem: React.FC<GridItemProps> = (props) => {
  const { children, ...rest } = props;
  return (
    <Grid item {...rest}>
      {children}
    </Grid>
  );
};

export default GridItem;
