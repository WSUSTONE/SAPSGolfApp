import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, Typography } from '@mui/material';

interface TeeInfoDialogProps {
  open: boolean;
  onClose: () => void;
}

const TeeInfoDialog: React.FC<TeeInfoDialogProps> = ({ open, onClose }) => {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Tee Assignment Rules</DialogTitle>
      <DialogContent>
        <DialogContentText>
          <Typography gutterBottom>
            <b>Tee assignments</b> are based on player position and age:
          </Typography>
          <ul>
            <li><b>Position 1-3</b>: Must play from the <b>Back/Blue</b> tees unless aged 65+.</li>
            <li><b>Position 4-6</b>: May play from <b>White</b> or <b>Forward</b> tees if aged 60+.</li>
            <li><b>All players 75+</b>: May play from <b>Forward/Gold</b> tees.</li>
            <li>Admins may override tee assignments for special cases.</li>
          </ul>
          <Typography variant="body2" color="text.secondary">
            Please contact your league admin if you have questions about your assigned tee.
          </Typography>
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="primary">Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default TeeInfoDialog;
