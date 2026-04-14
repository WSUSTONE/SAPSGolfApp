import React, { useState, useMemo } from 'react';
import {
  Box,
  TextField,
  InputAdornment,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { ResponsiveTableProps } from './ResponsiveTable';
import ResponsiveTable from './ResponsiveTable';

export interface SearchableTableProps<T = any> extends Omit<ResponsiveTableProps<T>, 'data'> {
  data: T[];
  searchFields?: (keyof T)[];
  searchPlaceholder?: string;
  onSearchChange?: (searchTerm: string, filteredData: T[]) => void;
  maxHeight?: number;
  sx?: any;
}

const SearchableTable = <T extends Record<string, any>>({
  data,
  searchFields = [],
  searchPlaceholder = "Search...",
  onSearchChange,
  ...tableProps
}: SearchableTableProps<T>) => {
  const [searchTerm, setSearchTerm] = useState('');
  const theme = useTheme();

  const filteredData = useMemo(() => {
    if (!searchTerm.trim() || searchFields.length === 0) {
      return data;
    }

    const lowerSearchTerm = searchTerm.toLowerCase();
    
    return data.filter((row) => {
      return searchFields.some((field) => {
        const value = row[field];
        if (value == null) return false;
        
        // Handle string values
        if (typeof value === 'string') {
          return value.toLowerCase().includes(lowerSearchTerm);
        }
        
        // Handle number values
        if (typeof value === 'number') {
          return value.toString().includes(lowerSearchTerm);
        }
        
        // Handle array values (e.g., for searching in nested data)
        if (Array.isArray(value)) {
          return value.some((item: any) => 
            typeof item === 'string' && item.toLowerCase().includes(lowerSearchTerm)
          );
        }
        
        return false;
      });
    });
  }, [data, searchTerm, searchFields]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newSearchTerm = event.target.value;
    setSearchTerm(newSearchTerm);
    onSearchChange?.(newSearchTerm, filteredData);
  };

  return (
    <Box>
      {/* Search Bar */}
      <Box sx={{ mb: 2.5 }}>
        <TextField
          fullWidth
          placeholder={searchPlaceholder}
          value={searchTerm}
          onChange={handleSearchChange}
          variant="outlined"
          size="medium"
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon 
                  sx={{ 
                    color: alpha('#64748b', 0.7),
                    fontSize: 20 
                  }} 
                />
              </InputAdornment>
            ),
            sx: {
              backgroundColor: (theme) => theme.palette.mode === 'dark' ? alpha('#1e293b', 0.95) : alpha('#ffffff', 0.95),
              borderRadius: 2,
              border: '1px solid',
              borderColor: (theme) => theme.palette.mode === 'dark' ? alpha('#475569', 0.5) : alpha('#e2e8f0', 0.8),
              boxShadow: (theme) => `0 1px 3px ${alpha(theme.palette.common.black, 0.1)}`,
              transition: theme.transitions.create(['border-color', 'box-shadow'], {
                duration: 200,
              }),
              '&:hover': {
                borderColor: (theme) => theme.palette.mode === 'dark' ? alpha('#64748b', 0.5) : alpha('#cbd5e1', 0.9),
                boxShadow: (theme) => `0 2px 4px ${alpha(theme.palette.common.black, 0.12)}`,
              },
              '&.Mui-focused': {
                borderColor: 'primary.main',
                boxShadow: (theme) => `0 0 0 3px ${alpha(theme.palette.primary.main, 0.1)}, 0 2px 4px ${alpha(theme.palette.common.black, 0.12)}`,
                backgroundColor: (theme) => theme.palette.mode === 'dark' ? alpha('#1e293b', 0.95) : alpha('#ffffff', 0.95),
              },
              '& .MuiOutlinedInput-notchedOutline': {
                border: 'none',
              },
            },
          }}
          sx={{
            '& .MuiInputLabel-root': {
              color: alpha('#64748b', 0.8),
              fontWeight: 500,
              '&.Mui-focused': {
                color: '#3b82f6',
              },
            },
          }}
        />
        
        {/* Results count */}
        {searchTerm.trim() && (
          <Typography
            variant="body2"
            sx={{
              mt: 1,
              color: alpha('#64748b', 0.8),
              fontSize: '0.875rem',
            }}
          >
            {filteredData.length} of {data.length} results
          </Typography>
        )}
      </Box>

      {/* Table */}
      <ResponsiveTable
        {...tableProps}
        data={filteredData}
      />
    </Box>
  );
};

export default SearchableTable;
