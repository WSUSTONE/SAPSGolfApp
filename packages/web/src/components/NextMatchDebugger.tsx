import React, { useState } from 'react';
import { Card, CardContent, Typography, Box, Button } from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';

export const NextMatchDebugger: React.FC = () => {
  const [rawData, setRawData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, player, isLinked } = useAuth();
  const serviceFactory = useServiceFactory();
  
  const fetchRawData = async () => {
    if (!user?.id || !isLinked || !player?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Direct Supabase query for diagnostic purposes
      const matchesService = serviceFactory.getMatchesService();
      // Access the supabase client through the public property if available
      // @ts-ignore - Accessing internal supabase client for debugging
      const supabase = matchesService.supabase;
      
      // Test 1: Check view directly
      const { data: viewData, error: viewError } = await supabase
        .from('player_next_match_view')
        .select('*')
        .eq('player_id', player.id);
        
      // Test 2: Check RPC
      const { data: rpcData, error: rpcError } = await supabase
        .rpc('get_player_next_match', { p_player_id: player.id });
        
      // Test 3: Check match service method
      let serviceData = null;
      let serviceError = null;
      
      try {
        serviceData = await matchesService.getPlayerNextMatch(player.id);
      } catch (err: any) {
        serviceError = err.message || 'Service error';
      }
      
      // Test 4: Check raw player matches
      const { data: rawMatches, error: rawMatchError } = await supabase
        .from('player_matches')
        .select('id, player_id, match_id, opponent_id')
        .eq('player_id', player.id)
        .limit(3);
        
      // Compile results
      setRawData({
        viewData: { data: viewData, error: viewError?.message },
        rpcData: { data: rpcData, error: rpcError?.message },
        serviceData: { data: serviceData, error: serviceError },
        rawMatches: { data: rawMatches, error: rawMatchError?.message },
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      setError(err.message || 'Failed to fetch diagnostic data');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Typography variant="h6">Next Match Debugger</Typography>
        
        <Button 
          variant="contained" 
          color="primary" 
          onClick={fetchRawData}
          disabled={loading}
          sx={{ my: 2 }}
        >
          {loading ? 'Loading...' : 'Run Diagnostics'}
        </Button>
        
        {error && (
          <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>
        )}
        
        {rawData && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle1">Results:</Typography>
            <Box component="pre" sx={{ 
              overflowX: 'auto', 
              bgcolor: '#f5f5f5', 
              p: 2, 
              fontSize: '0.8rem',
              maxHeight: '400px',
              overflowY: 'auto'
            }}>
              {JSON.stringify(rawData, null, 2)}
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
