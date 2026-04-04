import React, { useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  Alert,
  Link as MuiLink,
} from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import AndroidIcon from '@mui/icons-material/Android';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import MainHero from '../components/common/MainHero';

// Default URLs - can be overridden by environment variables
const ANDROID_PLAY_STORE_URL = import.meta.env.VITE_ANDROID_PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp';
const ANDROID_JOIN_TESTING_URL = import.meta.env.VITE_ANDROID_JOIN_TESTING_URL || 'https://play.google.com/apps/testing/com.wsustone.sapsgolfapp';

const IOS_APP_STORE_URL = import.meta.env.VITE_IOS_APP_STORE_URL || 'https://apps.apple.com/us/app/saps-golf/id6747824510';
const IOS_APP_NAME = 'SAPS Golf';
const ANDROID_INVITE_SUBJECT = "I'd like to opt into Android testing of SAPS app.";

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

  const androidInviteMailtoHref = useMemo(() => {
    const subject = encodeURIComponent(ANDROID_INVITE_SUBJECT);
    const body = encodeURIComponent(
      `Hi Juston,\n\n${ANDROID_INVITE_SUBJECT}\n\nMy Google Play email is: (fill in)\n\nThanks!`
    );

    return `mailto:justonmorgan@gmail.com?subject=${subject}&body=${body}`;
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
              <Typography variant="h5">Android (Play Store Test App)</Typography>
            </Box>

            <Typography variant="body2" sx={{ mb: 2 }}>
              The Android app is available as a Play Store testing release.
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Button
                variant="contained"
                color="success"
                href={ANDROID_JOIN_TESTING_URL}
                target="_blank"
                rel="noreferrer"
                endIcon={<OpenInNewIcon />}
              >
                Join Android Testing
              </Button>

              <Button
                variant="outlined"
                color="success"
                href={ANDROID_PLAY_STORE_URL}
                target="_blank"
                rel="noreferrer"
                endIcon={<OpenInNewIcon />}
              >
                View on Play Store
              </Button>
            </Box>

            <Typography variant="body2" sx={{ mt: 2 }}>
              If the Play Store says you don’t have access yet, make sure you first joined the testing program using the link above.
              {' '}If you still cannot access it, email{' '}
              <MuiLink href={androidInviteMailtoHref}>justonmorgan@gmail.com</MuiLink>{' '}
              with your Google Play email so you can be added as a tester.
            </Typography>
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
