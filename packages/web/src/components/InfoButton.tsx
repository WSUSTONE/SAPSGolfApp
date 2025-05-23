import React from 'react';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { IconButton, Tooltip } from '@mui/material';

interface InfoButtonProps {
  onClick: () => void;
  tooltip?: string;
}

const InfoButton: React.FC<InfoButtonProps> = ({ onClick, tooltip }) => {
  return (
    <Tooltip title={tooltip || 'More information'}>
      <IconButton size="small" onClick={onClick} aria-label="info">
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
};

export default InfoButton;
