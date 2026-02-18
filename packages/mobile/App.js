import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Dimensions,
  ImageBackground,
  Image,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as useLatestCallbackModule from 'use-latest-callback';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as ScreenOrientation from 'expo-screen-orientation';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import LoginScreen from './src/components/LoginScreen';
import { HorizontalScorecardView } from './src/components/golf/HorizontalScorecardView';
import DashboardScreen from './src/screens/DashboardScreen';
import RulesAndBylawsScreen from './src/screens/RulesAndBylawsScreen';
import DocumentDetailScreen from './src/screens/DocumentDetailScreen';
import LeaderboardScreen from './src/screens/LeaderboardScreen';
import PotGamesScreen from './src/screens/PotGamesScreen';
import TeamScreen from './src/screens/TeamScreen';
import TeamsBrowserScreen from './src/screens/TeamsBrowserScreen';
import TeamResultsScreen from './src/screens/TeamResultsScreen';
import ScoringScreen from './src/screens/ScoringScreen';
import PlayerDetailsScreen from './src/screens/PlayerDetailsScreen';
import InformationScreen from './src/screens/InformationScreen';
import DraftStatusScreen from './src/screens/DraftStatusScreen';
import DraftPickerScreen from './src/screens/DraftPickerScreen';
import DraftResultsScreen from './src/screens/DraftResultsScreen';
import TournamentsScreen from './src/screens/TournamentsScreen';
import TournamentDetailsScreen from './src/screens/TournamentDetailsScreen';
import TournamentScorecardScreen from './src/screens/TournamentScorecardScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import FeedbackScreen from './src/screens/FeedbackScreen';
import SeasonSignupScreen from './src/screens/SeasonSignupScreen';
import PlayerSetupScreen from './src/screens/PlayerSetupScreen';
import NotificationTestScreen from './src/screens/NotificationTestScreen';
import MessageBanner from './src/components/MessageBanner';
import { CommonStyles, Colors } from './src/styles/CommonStyles';
import { MenuProvider } from './src/contexts/MenuContext';
import GlobalMenu from './src/components/ui/GlobalMenu';
import HamburgerButton from './src/components/ui/HamburgerButton';
import { navigationRef } from './src/navigation/navigationRef';
import { Provider as PaperProvider } from 'react-native-paper';
import ChatFab from './src/components/chat/ChatFab';
import ChatAssistantModal from './src/components/chat/ChatAssistantModal';
import { supabase } from './src/config/supabase';
import { getApp } from '@react-native-firebase/app';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider } from '@react-native-firebase/app-check';

// Initialize Firebase App Check
// In development: uses debug token (configure in Firebase Console)
// In production: uses App Attest (iOS) or Play Integrity (Android)
(async () => {
  try {
    console.log('Firebase App Check: Initializing...');
    
    // Create and configure the custom provider
    const rnfbProvider = new ReactNativeFirebaseAppCheckProvider();
    rnfbProvider.configure({
      android: {
        provider: __DEV__ ? 'debug' : 'playIntegrity',
      },
      apple: {
        provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback',
      },
    });

    // Initialize App Check with the custom provider
    const appCheckInstance = await initializeAppCheck(getApp(), {
      provider: rnfbProvider,
      isTokenAutoRefreshEnabled: true,
    });

    console.log('✅ Firebase App Check initialized successfully');

    // Verify it's working by getting a token
    if (__DEV__) {
      try {
        const { token } = await appCheckInstance.getToken(true);
        if (token.length > 0) {
          console.log('✅ App Check verification passed');
        }
      } catch (error) {
        console.warn('⚠️ App Check token retrieval failed (this is normal if debug token not registered):', error.message);
      }
    }
  } catch (error) {
    console.error('❌ App Check initialization error:', error);
    // Don't crash the app if App Check fails
  }
})();

// Polyfill for react-native-paper expecting CommonJS default export from use-latest-callback
if (useLatestCallbackModule) {
  const isFunctionModule = typeof useLatestCallbackModule === 'function';
  const shim =
    useLatestCallbackModule.default ||
    useLatestCallbackModule.useLatestCallback ||
    useLatestCallbackModule['default_export'] ||
    (isFunctionModule ? useLatestCallbackModule : null);

  if (typeof shim === 'function' && !useLatestCallbackModule.default) {
    // Ensure both default export and module itself point to a callable function
    // eslint-disable-next-line no-param-reassign
    useLatestCallbackModule.default = shim;
  }
}

const Stack = createNativeStackNavigator();

// ScoringScreen wrapper for stack navigation
function ScoringScreenWrapper({ route, navigation }) {
  const { match, readOnly = false } = route.params;
  
  const handleClose = () => {
    navigation.goBack();
  };
  
  return (
    <ScoringScreen 
      match={match}
      onClose={handleClose}
      readOnly={readOnly} // Pass read-only flag to ScoringScreen
    />
  );
}

// All styles have been moved to CommonStyles.js for better maintainability

// Main App component that handles authentication state
function AppContent() {
  const { user, player, playerData, isLoading, isLinked, isAdmin, adminModeEnabled } = useAuth();
  const insets = useSafeAreaInsets();
  console.log('WATERMARK status', { isLoading, isAuthenticated: !!user, isLinked });
  const [chatVisible, setChatVisible] = useState(false);
  const [banner, setBanner] = useState(null);

  const activePersona = isAdmin && adminModeEnabled ? 'admin' : 'mobile_golfer';

  // Fetch active banner
  useEffect(() => {
    fetchActiveBanner();

    // Subscribe to banner changes
    const subscription = supabase
      .channel('banner_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'banner_messages',
      }, () => {
        fetchActiveBanner();
      })
      .subscribe();

    return () => subscription.unsubscribe();
  }, []);

  const fetchActiveBanner = async () => {
    try {
      const { data } = await supabase.rpc('get_active_banner');
      setBanner(data && data.length > 0 ? data[0] : null);
    } catch (err) {
      console.error('Error fetching banner:', err);
    }
  };

  // Push notifications disabled until infrastructure is re-enabled
  useEffect(() => {
    return undefined;
  }, [user, playerData]);

  // Tablet detection for watermark scaling (approximate threshold)
  const isTablet = Math.min(Dimensions.get('window').width, Dimensions.get('window').height) >= 600;
  const overlayWidth = isTablet ? '45%' : '37.5%';

  if (isLoading) {
    console.log(`WATERMARK: Loading FINAL (overlay ${overlayWidth}, opacity 0.103)`);
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="auto" />
        <View style={CommonStyles.loadingContainer}>
          <ActivityIndicator size="large" color="#34C759" />
          <Text style={CommonStyles.loadingText}>Connecting to SAPS Golf...</Text>
        </View>
        {/* Subtle centered watermark overlay */}
        <View pointerEvents="none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0, bottom: insets.bottom, justifyContent: 'center', alignItems: 'center' }}>
          <Image
            source={require('./assets/saps_512.png')}
            resizeMode="contain"
            style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.103 }}
          />
        </View>
      </View>
    );
  }

  if (!user) {
    console.log(`WATERMARK: Login FINAL (overlay ${overlayWidth}, opacity 0.103)`);
    return (
      <View style={{ flex: 1 }}>
        <LoginScreen onLoginSuccess={() => {}} />
        {/* Subtle centered watermark overlay */}
        <View pointerEvents="none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0, bottom: insets.bottom, justifyContent: 'center', alignItems: 'center' }}>
          <Image
            source={require('./assets/saps_512.png')}
            resizeMode="contain"
            style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.103 }}
          />
        </View>
      </View>
    );
  }

  // If user is authenticated but not linked to a player profile, show PlayerSetup
  if (user && !isLinked) {
    console.log(`WATERMARK: PlayerSetup (overlay ${overlayWidth}, opacity 0.103)`);
    return (
      <View style={{ flex: 1 }}>
        <NavigationContainer ref={navigationRef}>
          <Stack.Navigator 
            initialRouteName="PlayerSetup"
            screenOptions={{
              headerShown: true,
              headerStyle: {
                backgroundColor: Colors.primary,
              },
              headerTintColor: '#fff',
              headerTitleStyle: {
                fontWeight: 'bold',
              },
            }}
          >
            <Stack.Screen 
              name="PlayerSetup" 
              component={PlayerSetupScreen} 
              options={{ 
                title: 'Complete Your Profile',
                headerShown: false,
                gestureEnabled: false
              }}
            />
          </Stack.Navigator>
        </NavigationContainer>
        {/* Subtle centered watermark overlay */}
        <View pointerEvents="none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0, bottom: insets.bottom, justifyContent: 'center', alignItems: 'center' }}>
          <Image
            source={require('./assets/saps_512.png')}
            resizeMode="contain"
            style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.103 }}
          />
        </View>
      </View>
    );
  }

  console.log(`WATERMARK: Auth FINAL (overlay ${overlayWidth}, opacity 0.103; no background)`);
  return (
    <View style={{ flex: 1 }}>
      {/* Admin-managed banner */}
      {banner && (
        <MessageBanner
          message={banner.message}
          severity={banner.severity}
          storageKey={banner.storage_key}
          autoHideDuration={banner.auto_hide_duration}
        />
      )}
      <NavigationContainer ref={navigationRef}>
        <Stack.Navigator 
          initialRouteName="Dashboard"
          screenOptions={{
            headerShown: true, // Show native headers with back arrows
            headerStyle: {
              backgroundColor: Colors.primary,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen 
            name="Dashboard" 
            component={DashboardScreen} 
            options={{ 
              headerShown: false, // Hide header on Dashboard (hamburger menu instead)
              gestureEnabled: false   // Disable swipe back on root
            }}
          />
          <Stack.Screen 
            name="ScoringScreen" 
            component={ScoringScreenWrapper} 
            options={{ 
              title: 'Scorecard',
              presentation: 'fullScreenModal',
              animation: 'slide_from_bottom'
            }}
          />
          <Stack.Screen 
            name="Leaderboard" 
            component={LeaderboardScreen} 
            options={{ 
              title: 'Leaderboard',
              presentation: 'card',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="PotGames" 
            component={PotGamesScreen} 
            options={{ 
              title: 'Pot Games',
              presentation: 'modal',
              animation: 'slide_from_bottom'
            }}
          />
          <Stack.Screen 
            name="Team" 
            component={TeamScreen} 
            options={{ 
              title: 'Team Roster',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="TeamsBrowser" 
            component={TeamsBrowserScreen} 
            options={{ 
              title: 'Browse Teams',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="TeamResults" 
            component={TeamResultsScreen} 
            options={{ 
              title: 'Team Results',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="PlayerDetails" 
            component={PlayerDetailsScreen} 
            options={{ 
              title: 'Player Details',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="Information" 
            component={InformationScreen} 
            options={{ 
              title: 'Information',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{
              title: 'Notifications',
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen 
            name="NotificationTest" 
            component={NotificationTestScreen} 
            options={{ 
              title: 'Notifications & Calendar Test',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen
            name="RulesAndBylaws"
            component={RulesAndBylawsScreen}
            options={{
              title: 'Rules & Bylaws',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen
            name="DocumentDetail"
            component={DocumentDetailScreen}
            options={{
              title: 'Document',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="DraftStatus" 
            component={DraftStatusScreen} 
            options={{ 
              title: 'Draft Status',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="DraftPicker" 
            component={DraftPickerScreen} 
            options={{ 
              title: 'Pick Player',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="DraftResults" 
            component={DraftResultsScreen} 
            options={{ 
              title: 'Draft Results',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="Tournaments" 
            component={TournamentsScreen} 
            options={{ 
              title: 'Tournaments',
              presentation: 'card',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="TournamentDetails" 
            component={TournamentDetailsScreen} 
            options={{ 
              title: 'Tournament',
              presentation: 'card',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen 
            name="TournamentScorecard" 
            component={TournamentScorecardScreen} 
            options={{ 
              title: 'Match Scorecard',
              presentation: 'card',
              animation: 'slide_from_right'
            }}
          />
          <Stack.Screen
            name="Feedback"
            component={FeedbackScreen}
            options={{
              title: 'Send Feedback',
              animation: 'slide_from_right',
            }}
          />

          <Stack.Screen
            name="SeasonSignup"
            component={SeasonSignupScreen}
            options={{
              title: 'Season Signup',
              animation: 'slide_from_right',
            }}
          />
        </Stack.Navigator>
        {/* Global menu overlay */}
        <GlobalMenu />
      </NavigationContainer>
      {/* Subtle centered watermark overlay */}
      <View pointerEvents="none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0, bottom: insets.bottom, justifyContent: 'center', alignItems: 'center' }}>
        <Image
          source={require('./assets/saps_512.png')}
          resizeMode="contain"
          style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.103 }}
        />
      </View>
      <ChatFab onPress={() => setChatVisible(true)} />
      <ChatAssistantModal
        visible={chatVisible}
        persona={activePersona}
        onDismiss={() => setChatVisible(false)}
      />
    </View>
  );
}

// Root App component with SafeAreaProvider and AuthProvider
export default function App() {
  const [globalOrientation, setGlobalOrientation] = useState({
    isLandscape: false,
    orientation: 'portrait',
    dimensions: { width: 390, height: 844 }
  });
  
  useEffect(() => {
    console.log('🔍 ENHANCED GLOBAL ORIENTATION MONITOR STARTED');
    
    // Get initial orientation and dimensions
    const logInitialState = async () => {
      try {
        const initialOrientation = await ScreenOrientation.getOrientationAsync();
        const initialWindow = Dimensions.get('window');
        const initialScreen = Dimensions.get('screen');
        const isLandscape = initialWindow.width > initialWindow.height;
        
        console.log('📱 === INITIAL DEVICE STATE ===');
        console.log('Expo Orientation:', initialOrientation);
        console.log('Window dimensions:', initialWindow.width, 'x', initialWindow.height);
        console.log('Screen dimensions:', initialScreen.width, 'x', initialScreen.height);
        console.log('Window landscape:', isLandscape);
        console.log('================================');
        
        // Set initial global orientation state
        setGlobalOrientation({
          isLandscape,
          orientation: isLandscape ? 'landscape' : 'portrait',
          dimensions: initialWindow
        });
      } catch (error) {
        console.log('❌ Error getting initial orientation:', error);
      }
    };
    
    logInitialState();
    
    // Monitor expo-screen-orientation changes
    const orientationSubscription = ScreenOrientation.addOrientationChangeListener((event) => {
      console.log('🔄 === EXPO ORIENTATION CHANGE (GLOBAL) ===');
      console.log('Event:', event);
      console.log('New orientation:', event.orientationInfo.orientation);
      console.log('Orientation lock:', event.orientationLock);
      
      // Update global orientation state
      const isLandscape = event.orientationInfo.orientation === 3 || event.orientationInfo.orientation === 4;
      const currentWindow = Dimensions.get('window');
      
      setGlobalOrientation({
        isLandscape,
        orientation: isLandscape ? 'landscape' : 'portrait',
        dimensions: currentWindow
      });
      
      console.log('Global orientation state updated:', isLandscape ? 'LANDSCAPE' : 'PORTRAIT');
      console.log('==========================================');
    });
    
    // Monitor Dimensions changes as backup
    const dimensionsSubscription = Dimensions.addEventListener('change', ({ window, screen }) => {
      console.log('📐 === DIMENSIONS CHANGE (GLOBAL) ===');
      console.log('Window:', window.width, 'x', window.height);
      console.log('Screen:', screen.width, 'x', screen.height);
      const isLandscape = window.width > window.height;
      console.log('Window landscape:', isLandscape);
      console.log('Screen landscape:', screen.width > screen.height);
      
      // Update global orientation state as backup
      setGlobalOrientation(prev => ({
        ...prev,
        isLandscape,
        orientation: isLandscape ? 'landscape' : 'portrait',
        dimensions: window
      }));
      
      console.log('====================================');
    });
    
    // Cleanup
    return () => {
      console.log('🛑 GLOBAL ORIENTATION MONITOR STOPPED');
      orientationSubscription?.remove();
      dimensionsSubscription?.remove();
    };
  }, []);
  
  return (
    <SafeAreaProvider>
      <PaperProvider>
        <AuthProvider>
          <MenuProvider>
            <AppContent />
          </MenuProvider>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
