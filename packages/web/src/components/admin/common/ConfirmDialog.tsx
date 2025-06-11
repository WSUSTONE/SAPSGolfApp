import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button
} from '@mui/material';
import { useAdmin } from '../../../contexts/AdminContext';

interface ConfirmDialogProps {
  // No props needed as we're using context
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = () => {
  const { confirmDialog, hideConfirmDialog, handleConfirm } = useAdmin();
  
  return (
    <Dialog
      open={confirmDialog.open}
      onClose={hideConfirmDialog}
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-description"
    >
      <DialogTitle id="alert-dialog-title">
        {confirmDialog.title}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="alert-dialog-description">
          {confirmDialog.content}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={hideConfirmDialog} color="primary">
          Cancel
        </Button>
        <Button onClick={handleConfirm} color="primary" autoFocus>
          Confirm
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ConfirmDialog;
