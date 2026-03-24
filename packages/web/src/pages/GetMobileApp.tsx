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

// Default URLs - can be overridden by environment variables
const ANDROID_PLAY_STORE_URL = import.meta.env.VITE_ANDROID_PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp';
const ANDROID_JOIN_TESTING_URL = import.meta.env.VITE_ANDROID_JOIN_TESTING_URL || 'https://play.google.com/apps/testing/com.wsustone.sapsgolfapp';

const IOS_TESTFLIGHT_APPSTORE_URL = import.meta.env.VITE_IOS_TESTFLIGHT_URL || 'https://apps.apple.com/us/app/testflight/id899247664';
const IOS_INVITE_EMAIL = import.meta.env.VITE_IOS_INVITE_EMAIL || 'justonmorgan@gmail.com';
const IOS_INVITE_SUBJECT = "I'd like to opt into iOS testing of SAPS app.";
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

  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent(IOS_INVITE_SUBJECT);
    const body = encodeURIComponent(
      `Hi Juston,\n\n${IOS_INVITE_SUBJECT}\n\nMy Apple ID email is: (fill in)\n\nThanks!`
    );

    return `mailto:${IOS_INVITE_EMAIL}?subject=${subject}&body=${body}`;
  }, []);

  const androidInviteMailtoHref = useMemo(() => {
    const subject = encodeURIComponent(ANDROID_INVITE_SUBJECT);
    const body = encodeURIComponent(
      `Hi Juston,\n\n${ANDROID_INVITE_SUBJECT}\n\nMy Google Play email is: (fill in)\n\nThanks!`
    );

    return `mailto:${IOS_INVITE_EMAIL}?subject=${subject}&body=${body}`;
  }, []);

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Typography variant="h4" gutterBottom>
        Get the Mobile App
      </Typography>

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
              <MuiLink href={androidInviteMailtoHref}>{IOS_INVITE_EMAIL}</MuiLink>{' '}
              with your Google Play email so you can be added as a tester.
            </Typography>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <AppleIcon />
              <Typography variant="h5">iOS (TestFlight)</Typography>
            </Box>
            <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1  }}>
<strong>This is a temporary process until the app is available on the App Store.</strong>
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              The iOS app is distributed through <strong>TestFlight</strong> and you must be invited as a tester.
            </Typography>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Step 1: Request an invite
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Send an email to{' '}
              <MuiLink href={mailtoHref}>{IOS_INVITE_EMAIL}</MuiLink>{' '}
              with the subject:
              <br />
              <strong>{IOS_INVITE_SUBJECT}</strong>
              <br />
              and include the email address you use for your Apple ID.
            </Typography>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Step 2: Accept the Apple developer invite
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              After Juston adds you, Apple will send an email from{' '}
              <strong>App Store Connect &lt;no_reply@email.apple.com&gt;</strong> with the subject{' '}
              <strong>“You've been invited to App Store Connect.”</strong> Click <strong>Accept invitation</strong>,
              sign in with your Apple ID, and accept the invitation to join the SAPS Golf app.
            </Typography>
            <Paper variant="outlined" sx={{ p: 1.5, mb: 2, bgcolor: (theme) => theme.palette.action.hover }}>
              <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
                Email preview:<br />
                “Juston Morgan has invited you to access App Store Connect so you can help distribute and manage their apps.
                This suite of tools is used to submit apps, view sales reports, access app analytics, beta test apps, and more.
                Please accept this invitation within three days.”<br />
                — The App Store Connect Team
              </Typography>
            </Paper>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Step 3: Install TestFlight
            </Typography>
            <Button
              variant="outlined"
              href={IOS_TESTFLIGHT_APPSTORE_URL}
              target="_blank"
              rel="noreferrer"
              endIcon={<OpenInNewIcon />}
              sx={{ mb: 2 }}
            >
              Download TestFlight from the App Store
            </Button>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Step 4: Accept the TestFlight invite
            </Typography>
            <Typography variant="body2">
              Once Step 2 is complete, Juston will invite you to TestFlight. Apple will send an email from TestFlight
              that includes both a link to open the app and an invite code at the bottom—use either option to install the SAPS Golf beta.
            </Typography>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default GetMobileApp;
export { detectPlatform };
