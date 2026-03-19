import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Paper,
  Typography,
  useTheme,
  useMediaQuery,
  Stack,
  Divider,
} from '@mui/material';

// Types for the responsive table
export interface TableColumn<T = any> {
  id: string;
  label: string;
  minWidth?: number;
  align?: 'left' | 'center' | 'right';
  priority?: 'high' | 'medium' | 'low'; // For mobile column hiding
  format?: (value: any, row: T) => React.ReactNode;
  mobileLabel?: string; // Custom label for mobile cards
  hideOnMobile?: boolean; // Explicitly hide on mobile
  sortable?: boolean; // Enable column sorting
}

export type SortDirection = 'asc' | 'desc';

export interface ResponsiveTableProps<T = any> {
  columns: TableColumn<T>[];
  data: T[];
  keyField: string;
  loading?: boolean;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  renderActions?: (row: T) => React.ReactNode;
  mobileCardTitle?: (row: T) => string;
  mobileCardSubtitle?: (row: T) => string;
  sortField?: string;
  sortDirection?: SortDirection;
  onSort?: (field: string) => void;
}

const ResponsiveTable = <T extends Record<string, any>>({
  columns,
  data,
  keyField,
  loading = false,
  emptyMessage = 'No data available',
  onRowClick,
  renderActions,
  mobileCardTitle,
  mobileCardSubtitle,
  sortField,
  sortDirection = 'asc',
  onSort,
}: ResponsiveTableProps<T>) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  // Filter columns for mobile (hide low priority and explicitly hidden columns)
  const mobileColumns = columns.filter(
    col => !col.hideOnMobile && col.priority !== 'low'
  );

  // Desktop Table View
  const renderDesktopTable = () => (
    <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
      <Table stickyHeader>
        <TableHead>
          <TableRow>
            {columns.map((column) => (
              <TableCell
                key={column.id}
                align={column.align}
                style={{ minWidth: column.minWidth }}
                sx={{ 
                  fontWeight: 'bold',
                  backgroundColor: 'background.paper',
                  cursor: column.sortable ? 'pointer' : 'default',
                }}
              >
                {column.sortable && onSort ? (
                  <TableSortLabel
                    active={sortField === column.id}
                    direction={sortField === column.id ? sortDirection : 'asc'}
                    onClick={() => onSort(column.id)}
                  >
                    {column.label}
                  </TableSortLabel>
                ) : (
                  column.label
                )}
              </TableCell>
            ))}
            {renderActions && (
              <TableCell align="right" sx={{ fontWeight: 'bold', backgroundColor: 'background.paper' }}>
                Actions
              </TableCell>
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columns.length + (renderActions ? 1 : 0)} align="center">
                <Typography>Loading...</Typography>
              </TableCell>
            </TableRow>
          ) : data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length + (renderActions ? 1 : 0)} align="center">
                <Typography color="text.secondary">{emptyMessage}</Typography>
              </TableCell>
            </TableRow>
          ) : (
            data.map((row) => (
              <TableRow
                key={row[keyField]}
                hover={!!onRowClick}
                onClick={() => onRowClick?.(row)}
                sx={{ 
                  cursor: onRowClick ? 'pointer' : 'default',
                  '&:hover': onRowClick ? { backgroundColor: 'action.hover' } : {}
                }}
              >
                {columns.map((column) => (
                  <TableCell key={column.id} align={column.align}>
                    {column.format ? column.format(row[column.id], row) : row[column.id]}
                  </TableCell>
                ))}
                {renderActions && (
                  <TableCell align="right">
                    <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                      {renderActions(row)}
                    </Box>
                  </TableCell>
                )}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );

  // Mobile Card View
  const renderMobileCards = () => (
    <Stack spacing={2}>
      {loading ? (
        <Card>
          <CardContent>
            <Typography align="center">Loading...</Typography>
          </CardContent>
        </Card>
      ) : data.length === 0 ? (
        <Card>
          <CardContent>
            <Typography align="center" color="text.secondary">
              {emptyMessage}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        data.map((row) => (
          <Card
            key={row[keyField]}
            onClick={() => onRowClick?.(row)}
            sx={{
              cursor: onRowClick ? 'pointer' : 'default',
              '&:hover': onRowClick ? { 
                boxShadow: theme.shadows[4],
                transform: 'translateY(-1px)',
                transition: 'all 0.2s ease-in-out'
              } : {}
            }}
          >
            <CardContent sx={{ pb: renderActions ? 1 : 2 }}>
              {/* Card Title and Subtitle */}
              {(mobileCardTitle || mobileCardSubtitle) && (
                <Box sx={{ mb: 2 }}>
                  {mobileCardTitle && (
                    <Typography variant="h6" component="div" sx={{ mb: 0.5 }}>
                      {mobileCardTitle(row)}
                    </Typography>
                  )}
                  {mobileCardSubtitle && (
                    <Typography variant="body2" color="text.secondary">
                      {mobileCardSubtitle(row)}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Card Fields */}
              <Stack spacing={1.5}>
                {mobileColumns.map((column, index) => {
                  const value = column.format ? column.format(row[column.id], row) : row[column.id];
                  const label = column.mobileLabel || column.label;
                  
                  return (
                    <Box key={column.id}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
                        <Typography variant="body2" color="text.secondary" sx={{ minWidth: '80px', fontWeight: 500 }}>
                          {label}:
                        </Typography>
                        <Box sx={{ flex: 1, textAlign: 'right' }}>
                          {React.isValidElement(value) ? value : (
                            <Typography variant="body2">
                              {value || '-'}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                      {index < mobileColumns.length - 1 && <Divider sx={{ mt: 1 }} />}
                    </Box>
                  );
                })}
              </Stack>

              {/* Actions */}
              {renderActions && (
                <Box sx={{ mt: 2, pt: 1, borderTop: 1, borderColor: 'divider' }}>
                  <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    {renderActions(row)}
                  </Box>
                </Box>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </Stack>
  );

  return (
    <Box>
      {isMobile ? renderMobileCards() : renderDesktopTable()}
    </Box>
  );
};

export default ResponsiveTable;
