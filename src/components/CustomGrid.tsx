import React, { ReactNode } from 'react';
import { Grid, SxProps, Theme } from '@mui/material';

interface CustomGridProps {
  children?: ReactNode;
  container?: boolean;
  item?: boolean;
  xs?: number | boolean;
  sm?: number | boolean;
  md?: number | boolean;
  lg?: number | boolean;
  xl?: number | boolean;
  spacing?: number;
  sx?: SxProps<Theme>;
  justifyContent?: string;
  alignItems?: string;
  direction?: 'row' | 'row-reverse' | 'column' | 'column-reverse';
}

export const CustomGrid: React.FC<CustomGridProps> = (props) => {
  const { children, ...rest } = props;
  
  // Use Grid directly with spread props to avoid TypeScript errors
  return (
    <Grid {...rest}>
      {children}
    </Grid>
  );
};

export default CustomGrid;
