import React, { useState, useEffect } from 'react';
import { Player } from '@saps-golf/shared/types/player';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Stack
} from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import SAPSLogo from '../components/SAPSLogo';

const PlayerSetup: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { signUp, user } = useAuth();
  const serviceFactory = useServiceFactory();
  
  // Get email and password from location state or use existing user data
  const locationState = location.state as { email?: string; password?: string; message?: string } || {};
  const { email: locationEmail, password, message } = locationState;
  
  const [form, setForm] = useState({
    name: user?.user_metadata?.full_name || '',
    email: user?.email || locationEmail || '',
    phone: '',
    index: 0,
    dateOfBirth: '',
    yearsActive: 0
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(message || null);
  
  // Set initial form values from location state
  useEffect(() => {
    if (locationEmail) {
      setForm(prev => ({
        ...prev,
        email: locationEmail
      }));
    }
  }, [locationEmail]);

  // Helper function to safely handle null values from form fields
  const getNullableString = (value: string): string | null => {
    return value.trim() || null;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    
    try {
      // Validate required fields
      if (!form.name || !form.email) {
        throw new Error('Name and email are required');
      }
      
      // Get AdminService from the factory
      const adminService = await serviceFactory.getAdminService();
      const playerData: Omit<Player, 'id' | 'created_at' | 'updated_at'> = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: getNullableString(form.phone),
        index: Number(form.index) || 0,
        date_of_birth: getNullableString(form.dateOfBirth),
        years_active: Number(form.yearsActive) || 0,
        is_active: false // New players start as inactive until approved by admin
      };

      if (password) {
        // For self-service signups, create the auth account first. The auth service
        // will create or update the corresponding player row to avoid duplicate inserts.
        const { error: signUpError } = await signUp(form.email, password, playerData);
        if (signUpError) {
          throw signUpError;
        }
      } else {
        // Admin-created players (no password) still need a direct insert
        const result = await adminService.createPlayer(playerData);
        if (!result.success || !result.data) {
          const errorMessage = result.error instanceof Error
            ? result.error.message
            : 'Player creation failed';
          throw new Error(errorMessage);
        }
      }

      // After successful creation or signup, redirect to login with success message
      const result = { success: true };
      if (result.success) {
        // After successful creation, redirect to login with success message
        navigate('/login', { 
          state: { 
            message: 'Profile setup complete! Your account is pending admin approval.',
            type: 'success' 
          } 
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to create player.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show loading state while checking auth state
  if (isSubmitting) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
      </Box>
    );
  }

  // If we don't have an email, redirect back to register
  if (!form.email) {
    navigate('/register');
    return null;
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
      <Paper sx={{ p: 4, maxWidth: 500, width: '100%' }} elevation={3}>
        <Box sx={{ mb: 3, display: 'flex', justifyContent: 'center' }}>
          <SAPSLogo size="medium" />
        </Box>
        <Typography variant="h5" component="h1" gutterBottom align="center">
          Complete Your Player Profile
        </Typography>
        <Typography variant="body1" color="text.secondary" gutterBottom>
          Please complete your player details to continue. Your account will be reviewed by an administrator.
        </Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <form onSubmit={handleSubmit}>
          <Stack spacing={2}>
            <TextField
              label="Name"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              fullWidth
            />
            <TextField
              label="Email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
              fullWidth
              disabled={!!user?.email}
            />
            <TextField
              label="Phone"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              fullWidth
            />
            <TextField
              label="Index"
              name="index"
              type="number"
              value={form.index}
              onChange={handleChange}
              fullWidth
            />
            <TextField
              label="Date of Birth"
              name="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={handleChange}
              fullWidth
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              label="Years Active in SAPS"
              name="yearsActive"
              type="number"
              value={form.yearsActive}
              onChange={handleChange}
              fullWidth
            />
            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={isSubmitting}
              fullWidth
            >
              {isSubmitting ? <CircularProgress size={24} /> : 'Save Player Profile'}
            </Button>
          </Stack>
        </form>
      </Paper>
    </Box>
  );
};

export default PlayerSetup;
