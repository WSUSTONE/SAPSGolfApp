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
import { alpha } from '@mui/material/styles';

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
  desktopMaxHeight?: number | string;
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
  desktopMaxHeight,
}: ResponsiveTableProps<T>) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  // Filter columns for mobile (hide low priority and explicitly hidden columns)
  const mobileColumns = columns.filter(
    col => !col.hideOnMobile && col.priority !== 'low'
  );

  // Desktop Table View
  const renderDesktopTable = () => (
    <TableContainer
      component={Paper}
      sx={{
        overflowX: 'auto',
        ...(desktopMaxHeight ? { maxHeight: desktopMaxHeight, overflowY: 'auto' } : {}),
        borderRadius: 2.5,
        border: '1px solid',
        borderColor: (theme) => alpha(theme.palette.divider, 0.5),
        background: (theme) => theme.palette.mode === 'dark'
          ? `linear-gradient(180deg, ${alpha('#1e293b', 0.98)} 0%, ${alpha('#0f172a', 0.94)} 100%)`
          : `linear-gradient(180deg, ${alpha('#ffffff', 0.98)} 0%, ${alpha('#f8fafc', 0.94)} 100%)`,
        boxShadow: (theme) => `0 1px 2px ${alpha(theme.palette.common.black, 0.06)}, 0 10px 26px ${alpha(theme.palette.common.black, 0.08)}`,
      }}
    >
      <Table stickyHeader>
        <TableHead>
          <TableRow>
            {columns.map((column) => (
              <TableCell
                key={column.id}
                align={column.align}
                style={{ minWidth: column.minWidth }}
                sx={{
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  letterSpacing: 0.4,
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                  backgroundColor: (theme) => theme.palette.mode === 'dark' ? alpha('#1e293b', 0.96) : alpha('#f8fafc', 0.96),
                  borderBottomColor: (theme) => alpha(theme.palette.divider, 0.5),
                  boxShadow: (theme) => `inset 0 -1px 0 ${alpha(theme.palette.divider, 0.5)}, 0 10px 14px -16px ${alpha(theme.palette.common.black, 0.6)}`,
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
              <TableCell
                align="right"
                sx={{
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  letterSpacing: 0.4,
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                  backgroundColor: alpha('#f8fafc', 0.96),
                  borderBottomColor: alpha('#1f2937', 0.12),
                  boxShadow: `inset 0 -1px 0 ${alpha('#1f2937', 0.12)}, 0 10px 14px -16px ${alpha('#0f172a', 0.6)}`,
                }}
              >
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
                  transition: 'background-color 160ms ease, transform 160ms ease',
                  '&:nth-of-type(odd)': {
                    backgroundColor: alpha('#f1f5f9', 0.78),
                  },
                  '&:hover': {
                    backgroundColor: alpha('#dbeafe', onRowClick ? 0.62 : 0.36),
                  },
                  '& .MuiTableCell-root': {
                    borderBottomColor: alpha('#1f2937', 0.08),
                  },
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
              borderRadius: 2.5,
              border: '1px solid',
              borderColor: (t) => alpha(t.palette.divider, 0.5),
              background: (t) => t.palette.mode === 'dark'
                ? `linear-gradient(180deg, ${alpha('#1e293b', 0.98)} 0%, ${alpha('#0f172a', 0.95)} 100%)`
                : `linear-gradient(180deg, ${alpha('#ffffff', 0.98)} 0%, ${alpha('#f8fafc', 0.95)} 100%)`,
              boxShadow: (t) => `0 1px 2px ${alpha(t.palette.common.black, 0.05)}, 0 8px 20px ${alpha(t.palette.common.black, 0.08)}`,
              transition: 'box-shadow 180ms ease, transform 180ms ease, border-color 180ms ease',
              '&:hover': {
                boxShadow: onRowClick ? theme.shadows[8] : (t) => `0 1px 2px ${alpha(t.palette.common.black, 0.05)}, 0 10px 24px ${alpha(t.palette.common.black, 0.09)}`,
                borderColor: (t) => alpha(t.palette.primary.main, 0.22),
                transform: onRowClick ? 'translateY(-2px)' : 'none',
              },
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
