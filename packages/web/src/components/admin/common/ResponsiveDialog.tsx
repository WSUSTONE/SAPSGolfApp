import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Typography,
  useTheme,
  useMediaQuery,
  Box,
  Slide,
} from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { TransitionProps } from '@mui/material/transitions';

// Slide transition for mobile full-screen dialogs
const Transition = React.forwardRef(function Transition(
  props: TransitionProps & {
    children: React.ReactElement;
  },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

export interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  fullWidth?: boolean;
  disableEscapeKeyDown?: boolean;
  showCloseButton?: boolean;
}

const ResponsiveDialog: React.FC<ResponsiveDialogProps> = ({
  open,
  onClose,
  title,
  children,
  actions,
  maxWidth = 'sm',
  fullWidth = true,
  disableEscapeKeyDown = false,
  showCloseButton = true,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={isMobile ? false : maxWidth}
      fullWidth={!isMobile && fullWidth}
      fullScreen={isMobile}
      TransitionComponent={isMobile ? Transition : undefined}
      disableEscapeKeyDown={disableEscapeKeyDown}
      sx={{
        '& .MuiDialog-paper': {
          ...(isMobile && {
            margin: 0,
            width: '100%',
            height: '100%',
            borderRadius: 0,
          }),
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          px: isMobile ? 2 : 3,
          py: isMobile ? 1.5 : 2,
          borderBottom: isMobile ? 1 : 0,
          borderColor: 'divider',
        }}
      >
        <Typography variant={isMobile ? 'h6' : 'h6'} component="div">
          {title}
        </Typography>
        {showCloseButton && (
          <IconButton
            onClick={onClose}
            size={isMobile ? 'medium' : 'small'}
            sx={{
              minWidth: isMobile ? '44px' : 'auto',
              minHeight: isMobile ? '44px' : 'auto',
            }}
          >
            <CloseIcon />
          </IconButton>
        )}
      </DialogTitle>

      <DialogContent
        sx={{
          px: isMobile ? 2 : 3,
          py: isMobile ? 2 : 2,
          ...(isMobile && {
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
          }),
        }}
      >
        <Box
          sx={{
            ...(isMobile && {
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
            }),
          }}
        >
          {children}
        </Box>
      </DialogContent>

      {actions && (
        <DialogActions
          sx={{
            px: isMobile ? 2 : 3,
            py: isMobile ? 2 : 1.5,
            gap: isMobile ? 1 : 0.5,
            borderTop: isMobile ? 1 : 0,
            borderColor: 'divider',
            flexDirection: isMobile ? 'column' : 'row',
            '& > *': {
              ...(isMobile && {
                width: '100%',
                minHeight: '44px',
              }),
            },
          }}
        >
          {actions}
        </DialogActions>
      )}
    </Dialog>
  );
};

export default ResponsiveDialog;
