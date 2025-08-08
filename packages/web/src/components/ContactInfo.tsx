import React from 'react';
import { Box, Link } from '@mui/material';
import { Email as EmailIcon, Phone as PhoneIcon } from '@mui/icons-material';

interface ContactInfoProps {
  email?: string;
  phone?: string | null;
  variant?: 'body1' | 'body2' | 'caption';
  showIcons?: boolean;
  direction?: 'row' | 'column';
  spacing?: number;
}

/**
 * Clickable contact information component
 * - Email links open default mail client
 * - Phone links initiate calls on mobile devices
 */
export const ContactInfo: React.FC<ContactInfoProps> = ({
  email,
  phone,
  variant = 'body1',
  showIcons = true,
  direction = 'column',
  spacing = 0.5
}) => {
  const handleEmailClick = (emailAddress: string) => {
    window.location.href = `mailto:${emailAddress}`;
  };

  const handlePhoneClick = (phoneNumber: string) => {
    // Clean phone number for tel: link (remove spaces, dashes, parentheses)
    const cleanPhone = phoneNumber.replace(/[\s\-\(\)]/g, '');
    window.location.href = `tel:${cleanPhone}`;
  };

  return (
    <Box 
      sx={{ 
        display: 'flex', 
        flexDirection: direction,
        gap: spacing,
        alignItems: direction === 'row' ? 'center' : 'flex-start'
      }}
    >
      {email && (
        <Link
          component="button"
          variant={variant}
          onClick={() => handleEmailClick(email)}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            textDecoration: 'none',
            color: 'primary.main',
            fontWeight: 500,
            cursor: 'pointer',
            '&:hover': {
              textDecoration: 'underline',
              color: 'primary.dark'
            },
            border: 'none',
            background: 'none',
            padding: 0,
            font: 'inherit',
            textAlign: 'left'
          }}
        >
          {showIcons && <EmailIcon fontSize="small" />}
          {email}
        </Link>
      )}
      
      {phone && (
        <Link
          component="button"
          variant={variant}
          onClick={() => handlePhoneClick(phone)}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            textDecoration: 'none',
            color: 'primary.main',
            fontWeight: 500,
            cursor: 'pointer',
            '&:hover': {
              textDecoration: 'underline',
              color: 'primary.dark'
            },
            border: 'none',
            background: 'none',
            padding: 0,
            font: 'inherit',
            textAlign: 'left'
          }}
        >
          {showIcons && <PhoneIcon fontSize="small" />}
          {phone}
        </Link>
      )}
    </Box>
  );
};

export default ContactInfo;
