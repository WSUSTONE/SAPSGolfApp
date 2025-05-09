import React, { useState } from 'react';
import { 
  Container, 
  Typography, 
  Box, 
  Button, 
  Paper, 
  Divider, 
  Alert, 
  CircularProgress,
  Stack
} from '@mui/material';
import { generateTestData, simulateMatchResults } from '../utils/generateTestData';
import { useAuth } from '../contexts/AuthContext';
import { Navigate } from 'react-router-dom';

const TestDataGenerator: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [result, setResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
      </Box>
    );
  }

  // Only allow access to authenticated users (in a real app, you'd restrict to admins)
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleGenerateTestData = async () => {
    setGenerating(true);
    setResult(null);
    
    try {
      const result = await generateTestData();
      setResult(result);
    } catch (error) {
      setResult({ 
        success: false, 
        message: 'An unexpected error occurred', 
        error 
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSimulateMatches = async () => {
    setSimulating(true);
    setResult(null);
    
    try {
      const result = await simulateMatchResults();
      setResult(result);
    } catch (error) {
      setResult({ 
        success: false, 
        message: 'An unexpected error occurred', 
        error 
      });
    } finally {
      setSimulating(false);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          Test Data Generator
        </Typography>
        
        <Typography variant="body1" paragraph>
          This utility allows you to generate test data for the SAPS Golf App, including players, teams, and matches.
        </Typography>
        
        <Alert severity="warning" sx={{ mb: 3 }}>
          Warning: This will add new data to your database. Use with caution in production environments.
        </Alert>
        
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" gutterBottom>
            Generate Test Season
          </Typography>
          <Typography variant="body2" paragraph>
            This will create:
            <ul>
              <li>1 test season</li>
              <li>4 teams with unique names</li>
              <li>24 random players (6 per team)</li>
              <li>3 weeks of scheduled matches (round-robin format)</li>
            </ul>
          </Typography>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={handleGenerateTestData}
            disabled={generating}
            startIcon={generating ? <CircularProgress size={20} color="inherit" /> : null}
          >
            {generating ? 'Generating...' : 'Generate Test Data'}
          </Button>
        </Box>
        
        <Divider sx={{ my: 3 }} />
        
        <Box>
          <Typography variant="h6" gutterBottom>
            Simulate Match Results
          </Typography>
          <Typography variant="body2" paragraph>
            This will simulate results for up to 5 scheduled matches, including:
            <ul>
              <li>Random scores for each player</li>
              <li>Calculated points based on head-to-head results</li>
              <li>Mark matches as completed</li>
            </ul>
          </Typography>
          <Button 
            variant="contained" 
            color="secondary" 
            onClick={handleSimulateMatches}
            disabled={simulating}
            startIcon={simulating ? <CircularProgress size={20} color="inherit" /> : null}
          >
            {simulating ? 'Simulating...' : 'Simulate Match Results'}
          </Button>
        </Box>
        
        {result && (
          <Box sx={{ mt: 4 }}>
            <Alert severity={result.success ? 'success' : 'error'}>
              {result.message}
            </Alert>
            {result.error && (
              <Box sx={{ mt: 2, p: 2, bgcolor: '#f5f5f5', borderRadius: 1, overflow: 'auto' }}>
                <Typography variant="body2" component="pre">
                  {JSON.stringify(result.error, null, 2)}
                </Typography>
              </Box>
            )}
          </Box>
        )}
      </Paper>
    </Container>
  );
};

export default TestDataGenerator;
