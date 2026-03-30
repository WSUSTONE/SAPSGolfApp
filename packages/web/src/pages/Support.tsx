import React from 'react';
import {
  Box,
  Typography,
  Paper,
  Stack,
  Grid,
  Button,
  Divider,
} from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import AndroidIcon from '@mui/icons-material/Android';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Link as RouterLink } from 'react-router-dom';

const DISCORD_INVITE_URL = 'https://discord.gg/GPtrCWCnSy';

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || 'wsustone@gmail.com';

const ANDROID_PLAY_STORE_URL =
  import.meta.env.VITE_ANDROID_PLAY_STORE_URL ||
  'https://play.google.com/store/apps/details?id=com.wsustone.sapsgolfapp';
const ANDROID_JOIN_TESTING_URL =
  import.meta.env.VITE_ANDROID_JOIN_TESTING_URL ||
  'https://play.google.com/apps/testing/com.wsustone.sapsgolfapp';

const IOS_APP_STORE_URL =
  import.meta.env.VITE_IOS_APP_STORE_URL ||
  'https://apps.apple.com/us/app/saps-golf/id6747824510';
const IOS_APP_NAME = 'SAPS Golf';

const Support: React.FC = () => {
  const mailtoHref = React.useMemo(() => {
    const subject = encodeURIComponent('SAPS Golf App Support');
    const body = encodeURIComponent('Hi,\n\nI need help with:\n\n(Describe the issue here)\n\nThanks!');
    return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  }, []);

  return (
    <Box
      sx={{
        p: { xs: 2, md: 3 },
        width: '100%',
        maxWidth: { xs: '100%', md: 1200, lg: 1400 },
        mx: 'auto',
      }}
    >
      <Stack spacing={1} sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1">
          Support
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Get help with the SAPS Golf app.
        </Typography>
      </Stack>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <Stack spacing={2}>
              <Typography variant="h6" component="h2">
                Quick Help
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Start here for common tasks.
              </Typography>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ flexWrap: { sm: 'wrap' } }}
              >
                <Button
                  component={RouterLink}
                  to="/how-tos"
                  variant="contained"
                  fullWidth
                  sx={{ minWidth: 180, flexGrow: 1 }}
                >
                  View How-Tos
                </Button>
                <Button
                  component={RouterLink}
                  to="/get-mobile-app"
                  variant="outlined"
                  fullWidth
                  sx={{ minWidth: 180, flexGrow: 1 }}
                >
                  Download the App
                </Button>
              </Stack>

              <Divider />

              <Typography variant="h6" component="h2">
                Join the Community
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Get real-time updates, ask questions, and chat with other SAPS members on Discord.
              </Typography>
              <Button
                href={DISCORD_INVITE_URL}
                variant="contained"
                color="primary"
                target="_blank"
                rel="noreferrer"
                endIcon={<OpenInNewIcon />}
                fullWidth
                sx={{ wordBreak: 'break-word' }}
              >
                Join Discord Server
              </Button>

              <Divider />

              <Typography variant="h6" component="h2">
                Contact Support
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Email is the fastest way to get help.
              </Typography>
              <Button
                href={mailtoHref}
                variant="contained"
                endIcon={<OpenInNewIcon />}
                fullWidth
                sx={{ wordBreak: 'break-word' }}
              >
                Email {SUPPORT_EMAIL}
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <Stack spacing={2}>
              <Typography variant="h6" component="h2">
                Download the Mobile Apps
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Install on your phone to check schedules, enter scores, and view leaderboards.
              </Typography>

              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <AndroidIcon color="success" />
                    <Typography variant="subtitle1">Android</Typography>
                  </Stack>

                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    sx={{ flexWrap: { sm: 'wrap' } }}
                  >
                    <Button
                      variant="contained"
                      color="success"
                      href={ANDROID_JOIN_TESTING_URL}
                      target="_blank"
                      rel="noreferrer"
                      endIcon={<OpenInNewIcon />}
                      fullWidth
                      sx={{ minWidth: 180, flexGrow: 1 }}
                    >
                      Join Testing
                    </Button>
                    <Button
                      variant="outlined"
                      color="success"
                      href={ANDROID_PLAY_STORE_URL}
                      target="_blank"
                      rel="noreferrer"
                      endIcon={<OpenInNewIcon />}
                      fullWidth
                      sx={{ minWidth: 180, flexGrow: 1 }}
                    >
                      View on Play Store
                    </Button>
                  </Stack>

                  <Typography variant="body2" color="text.secondary">
                    If access is still blocked after joining testing, email {SUPPORT_EMAIL} with your Google Play email
                    so you can be added as an Android tester.
                  </Typography>
                </Stack>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <AppleIcon />
                    <Typography variant="subtitle1">iOS (App Store)</Typography>
                  </Stack>

                  <Typography variant="body2" color="text.secondary">
                    The iOS app is now live on the App Store.
                  </Typography>

                  <Button
                    variant="contained"
                    href={IOS_APP_STORE_URL}
                    target="_blank"
                    rel="noreferrer"
                    endIcon={<OpenInNewIcon />}
                    fullWidth
                    sx={{ minWidth: 180, flexGrow: 1 }}
                  >
                    Download {IOS_APP_NAME} on the App Store
                  </Button>
                </Stack>
              </Paper>

            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Support;
