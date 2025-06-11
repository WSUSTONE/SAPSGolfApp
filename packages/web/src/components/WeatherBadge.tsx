import React, { useState, useEffect } from 'react';
import { Box, Typography, Tooltip, CircularProgress } from '@mui/material';
import WbSunnyIcon from '@mui/icons-material/WbSunny';
import UmbrellaIcon from '@mui/icons-material/BeachAccess';
import ThunderstormIcon from '@mui/icons-material/Thunderstorm';
import AcUnitIcon from '@mui/icons-material/AcUnit';
import CloudIcon from '@mui/icons-material/Cloud';
import { getWeatherByCoordinates, getWeatherByLocation, WeatherData } from '../../../shared/src/api/weatherApi';

interface WeatherBadgeProps {
  location?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

/**
 * A compact weather badge component for displaying in the title bar
 */
const WeatherBadge: React.FC<WeatherBadgeProps> = ({ location, coordinates }) => {
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch weather data when component mounts or location/coordinates change
  useEffect(() => {
    const fetchWeatherData = async () => {
      if (!coordinates && !location) {
        return;
      }

      setLoading(true);
      setError(null);

      try {
        let data: WeatherData;

        if (coordinates) {
          // Use coordinates if available (more precise)
          data = await getWeatherByCoordinates(
            coordinates.latitude,
            coordinates.longitude
          );
        } else if (location) {
          // Fall back to location name
          data = await getWeatherByLocation(location);
        } else {
          throw new Error('No location data available');
        }

        setWeatherData(data);
      } catch (err) {
        console.error('Error fetching weather:', err);
        setError(
          err instanceof Error 
            ? err.message 
            : 'Failed to fetch weather data'
        );
      } finally {
        setLoading(false);
      }
    };

    fetchWeatherData();
  }, [coordinates, location]);

  // Get the appropriate weather icon component based on the condition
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

  // If loading, show a loading indicator
  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <CircularProgress size={16} color="inherit" sx={{ opacity: 0.7, mr: 1 }} />
        <Typography variant="caption" color="inherit" sx={{ opacity: 0.7 }}>
          Loading...
        </Typography>
      </Box>
    );
  }

  // If error, show nothing (since this is a badge in the title bar)
  if (error || !weatherData) {
    return null;
  }

  // Render the weather badge with current temperature and icon
  return (
    <Tooltip 
      title={
        <Box>
          <Typography variant="body2">{weatherData.current.location}</Typography>
          <Typography variant="body2">
            {weatherData.current.condition} | Wind: {weatherData.current.windSpeed} mph {weatherData.current.windDirection}
          </Typography>
          <Typography variant="body2">
            Humidity: {weatherData.current.humidity}% | Feels like: {Math.round(weatherData.current.feelsLike)}°F
          </Typography>
        </Box>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
        {getWeatherIcon(weatherData.current.condition)}
        <Typography 
          variant="caption" 
          sx={{ 
            ml: 0.5, 
            fontWeight: 'medium',
            color: getTempColor(weatherData.current.temperature),
            whiteSpace: 'nowrap'
          }}
        >
          {Math.round(weatherData.current.temperature)}°F
        </Typography>
      </Box>
    </Tooltip>
  );
};

export default WeatherBadge;
