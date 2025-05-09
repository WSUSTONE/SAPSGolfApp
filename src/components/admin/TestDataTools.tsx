import React, { useState } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Stack
} from '@mui/material';
import { generateTestData, simulateMatchResults } from '../../utils/generateTestData';

interface TestDataToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TestDataTools: React.FC<TestDataToolsProps> = ({ setNotification }) => {
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);

  const handleGenerateTestData = async () => {
    setGenerating(true);
    setTestResult(null);
    
    try {
      const result = await generateTestData();
      setTestResult({ success: true, message: 'Test data generated successfully!' });
      setNotification({
        show: true,
        message: 'Test data generated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate test data', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate test data',
        severity: 'error'
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSimulateMatches = async () => {
    setSimulating(true);
    setTestResult(null);
    
    try {
      const result = await simulateMatchResults();
      setTestResult({ success: true, message: 'Match results simulated successfully!' });
      setNotification({
        show: true,
        message: 'Match results simulated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to simulate match results', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to simulate match results',
        severity: 'error'
      });
    } finally {
      setSimulating(false);
    }
  };

  return (
    <Paper sx={{ p: 2, mb: 2, backgroundColor: '#f5f5f5' }}>
      <Typography variant="h6" gutterBottom>
        Test Data Generator
      </Typography>
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary" paragraph>
          These tools help you quickly populate the database with test data for development and testing purposes.
        </Typography>
      </Box>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={handleGenerateTestData}
          disabled={generating}
        >
          {generating ? <CircularProgress size={24} /> : 'Generate Test Data'}
        </Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={handleSimulateMatches}
          disabled={simulating}
        >
          {simulating ? <CircularProgress size={24} /> : 'Simulate Match Results'}
        </Button>
      </Stack>
      
      {testResult && (
        <Box sx={{ mt: 2 }}>
          <Alert severity={testResult.success ? 'success' : 'error'}>
            {testResult.message}
          </Alert>
          {testResult.error && (
            <Box sx={{ mt: 2, p: 2, bgcolor: '#f5f5f5', borderRadius: 1, overflow: 'auto' }}>
              <Typography variant="body2" component="pre">
                {JSON.stringify(testResult.error, null, 2)}
              </Typography>
            </Box>
          )}
        </Box>
      )}
    </Paper>
  );
};

export default TestDataTools;
