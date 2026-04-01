import {
  Card,
  CardContent,
  Stack,
  Typography,
  Switch,
  FormControlLabel,
  Divider,
  Grid,
  Button,
  Paper,
  Box,
} from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';
import BugReportIcon from '@mui/icons-material/BugReport';
import { DEBUG_DOMAIN_METADATA, useDebugLogging } from '../../../../contexts/DebugLoggingContext';
import AdminHero from '../../common/AdminHero';

const SystemSettings = () => {
  const { settings, setDomainEnabled, toggleAll } = useDebugLogging();

  return (
    <>
      <AdminHero
        theme="green"
        title="System Settings"
        subtitle="Configure system-wide debugging and logging options for development and troubleshooting"
      />

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between" spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <BugReportIcon color={Object.values(settings).some(Boolean) ? 'warning' : 'disabled'} />
                <Typography variant="h6" component="h2">
                  Verbose Debug Logging
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" size="small" onClick={() => toggleAll(true)}>
                  Enable All
                </Button>
                <Button variant="outlined" size="small" onClick={() => toggleAll(false)}>
                  Disable All
                </Button>
              </Stack>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Toggle logging per feature area. Enable only what you need to diagnose an issue—everything stays off by
              default to keep the UI quiet.
            </Typography>
            <Divider />
            <Grid container spacing={3}>
              {Object.entries(DEBUG_DOMAIN_METADATA).map(([domain, meta]) => (
                <Grid key={domain} item xs={12} md={6} lg={4}>
                  <Stack spacing={1}>
                    <Typography variant="subtitle1">{meta.label}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {meta.description}
                    </Typography>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={settings[domain as keyof typeof settings]}
                          onChange={(event) => setDomainEnabled(domain as keyof typeof settings, event.target.checked)}
                          color="warning"
                        />
                      }
                      label={settings[domain as keyof typeof settings] ? 'Enabled' : 'Disabled'}
                    />
                  </Stack>
                </Grid>
              ))}
            </Grid>
          </Stack>
        </CardContent>
      </Card>
    </>
  );
};

export default SystemSettings;
