import React, { useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  Alert,
} from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import AndroidIcon from '@mui/icons-material/Android';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import MainHero from '../components/common/MainHero';

// Default URLs - can be overridden by environment variables
const ANDROID_PLAY_STORE_URL = import.meta.env.VITE_ANDROID_PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp';
const IOS_APP_STORE_URL = import.meta.env.VITE_IOS_APP_STORE_URL || 'https://apps.apple.com/us/app/saps-golf/id6747824510';
const IOS_APP_NAME = 'SAPS Golf';
const ANDROID_APP_NAME = 'SAPS Golf';

type DetectedPlatform = 'android' | 'ios' | 'unknown';

const detectPlatform = (ua: string): DetectedPlatform => {
  const lower = ua.toLowerCase();
  if (lower.includes('android')) return 'android';
  if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ipod')) return 'ios';
  return 'unknown';
};

const GetMobileApp: React.FC = () => {
  const platform = useMemo(() => {
    if (typeof navigator === 'undefined') return 'unknown' as const;
    return detectPlatform(navigator.userAgent || '');
  }, []);

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Get the Mobile App"
      />

      <Alert severity="info" sx={{ mb: 2 }}>
        Recommended for your device:{' '}
        <strong>
          {platform === 'android' ? 'Android' : platform === 'ios' ? 'iPhone / iPad (iOS)' : 'Unknown'}
        </strong>
      </Alert>

      <Grid container spacing={{ xs: 1.5, sm: 2 }}>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <AndroidIcon color="success" />
              <Typography variant="h5">Android (Google Play)</Typography>
            </Box>

            <Typography variant="body2" sx={{ mb: 2 }}>
              The Android app is now live on the Google Play Store.
            </Typography>

            <Button
              variant="contained"
              color="success"
              href={ANDROID_PLAY_STORE_URL}
              target="_blank"
              rel="noreferrer"
              endIcon={<OpenInNewIcon />}
            >
              Download {ANDROID_APP_NAME} on Google Play
            </Button>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <AppleIcon />
              <Typography variant="h5">iOS (App Store)</Typography>
            </Box>
            <Typography variant="body2" sx={{ mb: 2 }}>
              The iOS app is now live on the App Store.
            </Typography>

            <Button
              variant="contained"
              href={IOS_APP_STORE_URL}
              target="_blank"
              rel="noreferrer"
              endIcon={<OpenInNewIcon />}
            >
              Download {IOS_APP_NAME} on the App Store
            </Button>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default GetMobileApp;
export { detectPlatform };
