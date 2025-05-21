/**
 * WeatherAPI integration for golf course weather data
 * 
 * This module handles fetching and caching weather data for golf courses.
 * It uses the free tier of WeatherAPI.com which is rate-limited.
 */

// WeatherAPI.com response interfaces
interface WeatherCurrentResponse {
  location: {
    name: string;
    region: string;
    country: string;
    lat: number;
    lon: number;
    localtime: string;
  };
  current: {
    temp_c: number;
    temp_f: number;
    condition: {
      text: string;
      icon: string;
      code: number;
    };
    wind_mph: number;
    wind_kph: number;
    wind_degree: number;
    wind_dir: string;
    precip_mm: number;
    precip_in: number;
    humidity: number;
    cloud: number;
    feelslike_c: number;
    feelslike_f: number;
    vis_km: number;
    vis_miles: number;
    uv: number;
    gust_mph: number;
    gust_kph: number;
  };
}

interface WeatherForecastResponse extends WeatherCurrentResponse {
  forecast: {
    forecastday: ForecastDay[];
  };
}

interface ForecastDay {
  date: string;
  date_epoch: number;
  day: {
    maxtemp_c: number;
    maxtemp_f: number;
    mintemp_c: number;
    mintemp_f: number;
    avgtemp_c: number;
    avgtemp_f: number;
    maxwind_mph: number;
    maxwind_kph: number;
    totalprecip_mm: number;
    totalprecip_in: number;
    totalsnow_cm: number;
    avgvis_km: number;
    avgvis_miles: number;
    avghumidity: number;
    daily_will_it_rain: number;
    daily_chance_of_rain: number;
    daily_will_it_snow: number;
    daily_chance_of_snow: number;
    condition: {
      text: string;
      icon: string;
      code: number;
    };
    uv: number;
  };
  astro: {
    sunrise: string;
    sunset: string;
    moonrise: string;
    moonset: string;
    moon_phase: string;
    moon_illumination: string;
    is_moon_up: number;
    is_sun_up: number;
  };
  hour: any[]; // We don't need hourly forecast for now
}

// Weather data interfaces used in the app
export interface WeatherData {
  current: CurrentWeather;
  forecast: ForecastData[];
  lastUpdated: number;
  expiresAt: number;
}

export interface CurrentWeather {
  temperature: number;
  condition: string;
  iconUrl: string;
  windSpeed: number;
  windDirection: string;
  humidity: number;
  precipitation: number;
  feelsLike: number;
  location: string;
}

export interface ForecastData {
  date: string;
  maxTemp: number;
  minTemp: number;
  condition: string;
  iconUrl: string;
  chanceOfRain: number;
  sunrise: string;
  sunset: string;
  hourly?: HourlyForecast[];
}

export interface HourlyForecast {
  time: string;
  temperature: number;
  condition: string;
  iconUrl: string;
  chanceOfRain: number;
}

// Weather cache interface
interface WeatherCache {
  [key: string]: WeatherData;
}

// API Key management
// Using the hardcoded API key provided by the user
// Initialize from localStorage if available, otherwise use a default key
let apiKey = localStorage.getItem('weather_api_key') || '01ea1185911f4353846195943252005';

// Cache weather data to reduce API calls
let weatherCache: WeatherCache = {};

// Try to restore cache from localStorage
try {
  const savedCache = localStorage.getItem('weather_cache');
  if (savedCache) {
    weatherCache = JSON.parse(savedCache);
  }
} catch (e) {
  console.error('Failed to load weather cache from localStorage', e);
}

// Set the WeatherAPI key
export function setWeatherApiKey(key: string): void {
  apiKey = key;
  localStorage.setItem('weather_api_key', key);
  // Clear cache when API key changes
  weatherCache = {};
  localStorage.removeItem('weather_cache');
}

// Get the current WeatherAPI key
export function getWeatherApiKey(): string {
  return apiKey;
}

// Get weather data for a location by coordinates
export async function getWeatherByCoordinates(
  latitude: number, 
  longitude: number,
  days: number = 3
): Promise<WeatherData> {
  const cacheKey = `${latitude},${longitude}`;
  
  // Check if we have cached data
  const cachedData = getWeatherFromCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }
  
  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${apiKey}&q=${latitude},${longitude}&days=${days}&aqi=no`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Weather API error: ${response.status} ${response.statusText}`);
    }
    
    const data: WeatherForecastResponse = await response.json();
    const transformedData = transformWeatherData(data);
    
    // Cache the data
    cacheWeatherData(cacheKey, transformedData);
    
    return transformedData;
  } catch (error) {
    console.error('Error fetching weather data:', error);
    throw error;
  }
}

// Get weather data for a location by name
export async function getWeatherByLocation(
  location: string,
  days: number = 3
): Promise<WeatherData> {
  const cacheKey = location;
  
  // Check if we have cached data
  const cachedData = getWeatherFromCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }
  
  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${apiKey}&q=${encodeURIComponent(location)}&days=${days}&aqi=no`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Weather API error: ${response.status} ${response.statusText}`);
    }
    
    const data: WeatherForecastResponse = await response.json();
    const transformedData = transformWeatherData(data);
    
    // Cache the data
    cacheWeatherData(cacheKey, transformedData);
    
    return transformedData;
  } catch (error) {
    console.error('Error fetching weather data:', error);
    throw error;
  }
}

// Get weather for a specific date and time
export async function getWeatherForDateTime(
  location: string,
  date: string, // YYYY-MM-DD format
  time: string = "15:00" // 24-hour format (3 PM)
): Promise<HourlyForecast | null> {
  try {
    // Calculate how many days in the future this date is
    const targetDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);
    
    const daysDiff = Math.floor((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    // WeatherAPI.com free tier allows up to 3 days forecast
    if (daysDiff < 0 || daysDiff > 14) {
      console.warn('Date is outside the available forecast range (0-14 days)');
      return null;
    }
    
    // Fetch the weather data
    const weatherData = await getWeatherByLocation(location, daysDiff + 1);
    
    // Find the forecast for the target date
    const targetForecast = weatherData.forecast.find(f => f.date === date);
    if (!targetForecast || !targetForecast.hourly) {
      return null;
    }
    
    // Find the forecast for the specific time
    // Compare only the hour part
    const hourPart = time.split(':')[0];
    
    // More defensively handle the hourly data
    const targetHour = targetForecast.hourly.find(h => {
      if (!h || !h.time) return false;
      
      // Handle different time formats safely
      try {
        // Check if the time already has the correct format
        const forecastHour = h.time.includes(':') ? h.time.split(':')[0] : h.time;
        return forecastHour === hourPart;
      } catch (err) {
        console.warn('Error parsing forecast hour:', h.time, err);
        return false;
      }
    });
    
    return targetHour || null;
  } catch (error) {
    console.error('Error fetching weather for date and time:', error);
    return null;
  }
}

// Transform the API response into our app's weather data format
function transformWeatherData(data: WeatherForecastResponse): WeatherData {
  const current: CurrentWeather = {
    temperature: data.current.temp_f,
    condition: data.current.condition.text,
    iconUrl: formatWeatherIconUrl(data.current.condition.icon),
    windSpeed: data.current.wind_mph,
    windDirection: data.current.wind_dir,
    humidity: data.current.humidity,
    precipitation: data.current.precip_in,
    feelsLike: data.current.feelslike_f,
    location: `${data.location.name}, ${data.location.region}`
  };
  
  const forecast: ForecastData[] = data.forecast.forecastday.map(day => {
    // Process hourly forecasts if available
    const hourly: HourlyForecast[] = day.hour ? day.hour.map(hour => {
      // Ensure all the required fields exist before processing
      if (!hour || !hour.time || !hour.condition) {
        console.warn('Incomplete hourly forecast data:', hour);
        return {
          time: 'Unknown',
          temperature: 0,
          condition: 'Unknown',
          iconUrl: '',
          chanceOfRain: 0
        };
      }

      // Safely extract the time part
      let timeStr = 'Unknown';
      if (hour.time && typeof hour.time === 'string') {
        const timeParts = hour.time.split(' ');
        timeStr = timeParts.length > 1 ? timeParts[1] : hour.time;
      }
      
      return {
        time: timeStr,
        temperature: hour.temp_f || 0,
        condition: hour.condition?.text || 'Unknown',
        iconUrl: hour.condition?.icon ? formatWeatherIconUrl(hour.condition.icon) : '',
        chanceOfRain: hour.chance_of_rain || 0
      };
    }) : [];
    
    return {
      date: day.date,
      maxTemp: day.day.maxtemp_f,
      minTemp: day.day.mintemp_f,
      condition: day.day.condition.text,
      iconUrl: formatWeatherIconUrl(day.day.condition.icon),
      chanceOfRain: day.day.daily_chance_of_rain,
      sunrise: day.astro.sunrise,
      sunset: day.astro.sunset,
      hourly
    };
  });
  
  // Set expiration time for the cache (3 hours)
  const now = Date.now();
  const expiresAt = now + (3 * 60 * 60 * 1000);
  
  return {
    current,
    forecast,
    lastUpdated: now,
    expiresAt
  };
}

// Format the weather icon URL to use HTTPS
function formatWeatherIconUrl(iconUrl: string): string {
  // The API returns URLs with // at the start, make sure we use https
  if (iconUrl.startsWith('//')) {
    return `https:${iconUrl}`;
  }
  return iconUrl;
}

// Get weather data from the cache if available and not expired
function getWeatherFromCache(cacheKey: string): WeatherData | null {
  const cached = weatherCache[cacheKey];
  
  if (cached) {
    // Check if the cached data is still valid
    const now = Date.now();
    if (cached.expiresAt > now) {
      console.log(`Using cached weather data for ${cacheKey}`);
      return cached;
    } else {
      console.log(`Cached weather data for ${cacheKey} has expired`);
      // Remove expired cache entry
      delete weatherCache[cacheKey];
      try {
        localStorage.setItem('weather_cache', JSON.stringify(weatherCache));
      } catch (e) {
        console.error('Failed to update weather cache in localStorage', e);
      }
    }
  }
  
  return null;
}

// Cache weather data
function cacheWeatherData(cacheKey: string, data: WeatherData): void {
  weatherCache[cacheKey] = data;
  
  // Prune the cache if it gets too large
  const MAX_CACHE_ITEMS = 10;
  const cacheKeys = Object.keys(weatherCache);
  
  if (cacheKeys.length > MAX_CACHE_ITEMS) {
    // Remove oldest items
    const sortedKeys = cacheKeys.sort((a, b) => {
      return weatherCache[a].lastUpdated - weatherCache[b].lastUpdated;
    });
    
    // Keep only the most recent items
    const keysToRemove = sortedKeys.slice(0, sortedKeys.length - MAX_CACHE_ITEMS);
    keysToRemove.forEach(key => {
      delete weatherCache[key];
    });
  }
  
  // Update localStorage
  try {
    localStorage.setItem('weather_cache', JSON.stringify(weatherCache));
  } catch (e) {
    console.error('Failed to save weather cache to localStorage', e);
  }
}

// Get golf playing conditions assessment based on weather
export function assessGolfPlayingConditions(weather: WeatherData): {
  rating: 'excellent' | 'good' | 'fair' | 'poor' | 'bad';
  description: string;
  icon: string;
} {
  const { current } = weather;
  
  // Check for extreme conditions first
  if (current.condition.toLowerCase().includes('thunder') || 
      current.condition.toLowerCase().includes('lightning')) {
    return {
      rating: 'bad',
      description: 'Lightning danger - avoid playing',
      icon: 'thunderstorm'
    };
  }
  
  if (current.precipitation > 0.5) {
    return {
      rating: 'poor',
      description: 'Heavy rain will affect play',
      icon: 'umbrella'
    };
  }
  
  if (current.windSpeed > 25) {
    return {
      rating: 'poor',
      description: 'High winds will greatly affect ball flight',
      icon: 'air'
    };
  }
  
  // Check for good conditions
  if (current.temperature > 60 && current.temperature < 85 && 
      current.windSpeed < 10 && 
      current.precipitation === 0 && 
      (current.condition.toLowerCase().includes('sun') || 
       current.condition.toLowerCase().includes('clear'))) {
    return {
      rating: 'excellent',
      description: 'Perfect conditions for golf',
      icon: 'golf_course'
    };
  }
  
  // Check for good conditions with minor issues
  if (current.temperature > 55 && current.temperature < 90 && 
      current.windSpeed < 15 && 
      current.precipitation < 0.1) {
    return {
      rating: 'good',
      description: 'Good conditions for golf',
      icon: 'golf_course'
    };
  }
  
  // Fair conditions
  if (current.temperature > 45 && current.temperature < 95 && 
      current.windSpeed < 20 && 
      current.precipitation < 0.25) {
    return {
      rating: 'fair',
      description: 'Playable conditions with some challenges',
      icon: 'golf_course'
    };
  }
  
  // Everything else is poor
  return {
    rating: 'poor',
    description: 'Weather conditions will affect play',
    icon: 'sentiment_dissatisfied'
  };
}
