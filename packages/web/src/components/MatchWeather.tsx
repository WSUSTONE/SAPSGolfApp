import React, { useState, useEffect } from 'react';
import { Box, Typography, Chip, CircularProgress, Tooltip } from '@mui/material';
import WbSunnyIcon from '@mui/icons-material/WbSunny';
import UmbrellaIcon from '@mui/icons-material/BeachAccess';
import ThunderstormIcon from '@mui/icons-material/Thunderstorm';
import AcUnitIcon from '@mui/icons-material/AcUnit';
import CloudIcon from '@mui/icons-material/Cloud';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import { getWeatherForDateTime, HourlyForecast } from '../../../shared/src/api/weatherApi';

interface MatchWeatherProps {
  location: string;
  date: string; // YYYY-MM-DD format
  time?: string; // HH:MM format (24-hour), defaults to 15:00 (3 PM)
}

/**
 * Component to display weather forecast for a specific match
 */
const MatchWeather: React.FC<MatchWeatherProps> = ({ location, date, time = "15:00" }) => {
  const [forecast, setForecast] = useState<HourlyForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchForecast = async () => {
      if (!location || !date) {
        return;
      }

      // Check if the date is valid and not too far in the future
      const targetDate = new Date(date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      targetDate.setHours(0, 0, 0, 0);
      
      const daysDiff = Math.floor((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      
      // If date is too far in future or in the past, don't even try to fetch
      if (daysDiff < 0 || daysDiff > 14) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const forecastData = await getWeatherForDateTime(location, date, time);
        setForecast(forecastData);
      } catch (err) {
        console.error('Error fetching match weather:', err);
        setError(
          err instanceof Error 
            ? err.message 
            : 'Failed to fetch weather forecast'
        );
      } finally {
        setLoading(false);
      }
    };

    fetchForecast();
  }, [location, date, time]);

  // Get the appropriate weather icon component
  const getWeatherIcon = (condition: string) => {
    const lowerCondition = condition.toLowerCase();
    
    if (lowerCondition.includes('sun') || lowerCondition.includes('clear')) {
      return <WbSunnyIcon fontSize="small" sx={{ color: 'warning.main' }} />;
    } else if (lowerCondition.includes('rain') || lowerCondition.includes('drizzle')) {
      return <UmbrellaIcon fontSize="small" sx={{ color: 'info.main' }} />;
    } else if (lowerCondition.includes('storm') || lowerCondition.includes('thunder')) {
      return <ThunderstormIcon fontSize="small" sx={{ color: 'text.secondary' }} />;
    } else if (lowerCondition.includes('snow') || lowerCondition.includes('ice')) {
      return <AcUnitIcon fontSize="small" sx={{ color: 'info.light' }} />;
    } else {
      return <CloudIcon fontSize="small" sx={{ color: 'text.secondary' }} />;
    }
  };

  // Get color for temperature display
  const getTempColor = (temp: number) => {
    if (temp >= 90) return 'error.main'; // Hot
    if (temp >= 75) return 'warning.main'; // Warm
    if (temp >= 60) return 'success.main'; // Pleasant
    if (temp >= 45) return 'info.main'; // Cool
    return 'text.secondary'; // Cold
  };

  // Get rain chance color
  const getRainChanceColor = (chance: number) => {
    if (chance >= 70) return 'error.main';
    if (chance >= 40) return 'warning.main';
    if (chance >= 20) return 'info.main';
    return 'success.main';
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <CircularProgress size={16} />
      </Box>
    );
  }

  // Check if the date is too far in the future (> 14 days)
  const isFutureForecast = () => {
    if (!date) return false;
    
    const targetDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);
    
    const daysDiff = Math.floor((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return daysDiff > 14;
  };

  if (isFutureForecast()) {
    // Show a different UI for dates too far in the future
    return (
      <Tooltip title={`Weather forecast not available for dates more than 14 days ahead`}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <CalendarMonthIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
            Forecast Unavailable
          </Typography>
        </Box>
      </Tooltip>
    );
  }
  
  if (error || !forecast) {
    return null;
  }

  return (
    <Tooltip
      title={
        <Box>
          <Typography variant="body2">{location}</Typography>
          <Typography variant="body2">
            {forecast.condition} | {forecast.time}
          </Typography>
          <Typography variant="body2">
            Rain Chance: {forecast.chanceOfRain}%
          </Typography>
        </Box>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        {getWeatherIcon(forecast.condition)}
        <Typography 
          variant="caption" 
          sx={{ 
            ml: 0.5, 
            fontWeight: 'medium',
            color: getTempColor(forecast.temperature)
          }}
        >
          {Math.round(forecast.temperature)}°F
        </Typography>
        {forecast.chanceOfRain > 0 && (
          <Chip
            icon={<UmbrellaIcon fontSize="small" />}
            label={`${forecast.chanceOfRain}%`}
            size="small"
            sx={{ 
              ml: 1, 
              height: 20,
              color: getRainChanceColor(forecast.chanceOfRain),
              '& .MuiChip-icon': { 
                color: getRainChanceColor(forecast.chanceOfRain),
                ml: '4px',
                mr: '-4px'
              }
            }}
          />
        )}
      </Box>
    </Tooltip>
  );
};

export default MatchWeather;
