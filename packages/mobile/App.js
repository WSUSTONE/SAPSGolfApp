import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Alert,
  ActivityIndicator,
  Dimensions,
  Platform,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as useLatestCallbackModule from 'use-latest-callback';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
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
import DraftStatusScreen from './src/screens/DraftStatusScreen';
import DraftPickerScreen from './src/screens/DraftPickerScreen';
import DraftResultsScreen from './src/screens/DraftResultsScreen';
import TournamentsScreen from './src/screens/TournamentsScreen';
import TournamentDetailsScreen from './src/screens/TournamentDetailsScreen';
import TournamentScorecardScreen from './src/screens/TournamentScorecardScreen';
import TeamScorecardScreen from './src/screens/TeamScorecardScreen';
import PlayerDirectoryScreen from './src/screens/PlayerDirectoryScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import FeedbackScreen from './src/screens/FeedbackScreen';
import SeasonSignupScreen from './src/screens/SeasonSignupScreen';
import PlayerSetupScreen from './src/screens/PlayerSetupScreen';
import NotificationTestScreen from './src/screens/NotificationTestScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import MessageBanner from './src/components/MessageBanner';
import { CommonStyles, Colors } from './src/styles/CommonStyles';
import { MenuProvider } from './src/contexts/MenuContext';
import GlobalMenu from './src/components/ui/GlobalMenu';
import HamburgerButton from './src/components/ui/HamburgerButton';
import { navigationRef } from './src/navigation/navigationRef';
import { Provider as PaperProvider } from 'react-native-paper';
import { ChatProvider, useChatContext } from './src/contexts/ChatContext';
import { notificationService } from './src/services/notificationService';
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

// Custom header component to replace native iOS header
function CustomHeader({ navigation, title, showBack = true }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[customHeaderStyles.container, { paddingTop: insets.top + 8 }]}>
      <View style={customHeaderStyles.left}>
        {showBack && (
          <Text onPress={() => navigation.goBack()} style={customHeaderStyles.backButton}>
            ← Back
          </Text>
        )}
      </View>
      <View style={customHeaderStyles.center}>
        <Text style={customHeaderStyles.title}>{title}</Text>
      </View>
      <View style={customHeaderStyles.right}>
        <ChatHeaderButton />
        <NotificationsHeaderButton />
      </View>
    </View>
  );
}

const customHeaderStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingBottom: 12,
    minHeight: 44,
  },
  left: {
    minWidth: 70,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: {
    minWidth: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
  },
  backButton: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '400',
    paddingHorizontal: 4,
  },
  title: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

// Chat icon button for native headers
function ChatHeaderButton() {
  const { openChat } = useChatContext();
  return (
    <Text onPress={openChat} style={styles.headerIcon} accessibilityLabel="Open chat assistant">💬</Text>
  );
}

// Standard back button for headers (works on iOS and Android)
function BackButton({ navigation, label = 'Back' }) {
  return (
    <Text onPress={() => navigation.goBack()} style={styles.backButtonText} accessibilityLabel={label}>← {label}</Text>
  );
}

// Notifications bell button for native headers
function NotificationsHeaderButton() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    
    const fetchUnread = async () => {
      const count = await notificationService.getUnreadCount(user.id);
      setUnreadCount(count || 0);
    };
    
    fetchUnread();
    
    // Subscribe to notification changes
    const subscription = supabase
      .channel(`header-notifications-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
      }, () => {
        fetchUnread();
      })
      .subscribe();
    
    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user?.id]);

  return (
    <Pressable
      onPress={() => navigation.navigate('Notifications')}
      accessibilityLabel={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
    >
      <Text style={styles.headerIcon}>🔔</Text>
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

// Combined header right component with both buttons
function HeaderRightButtons() {
  return (
    <>
      <ChatHeaderButton />
      <NotificationsHeaderButton />
    </>
  );
}

// Main App component that handles authentication state
function AppContent() {
  const { user, player, playerData, isLoading, isLinked, isAdmin, adminModeEnabled } = useAuth();
  const [banner, setBanner] = useState(null);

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

  if (isLoading) {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="auto" />
        <View style={CommonStyles.loadingContainer}>
          <ActivityIndicator size="large" color="#34C759" />
          <Text style={CommonStyles.loadingText}>Connecting to SAPS Golf...</Text>
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={{ flex: 1 }}>
        <LoginScreen onLoginSuccess={() => {}} />
      </View>
    );
  }

  // If user is authenticated but not linked to a player profile, show PlayerSetup
  if (user && !isLinked) {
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
      </View>
    );
  }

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
          screenOptions={({ navigation, route }) => ({
            headerShown: true,
            header: () => <CustomHeader navigation={navigation} title={route?.name || ''} />,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: '#fff' },
          })}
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
            options={({ navigation }) => ({
              title: 'Scorecard',
              presentation: 'fullScreenModal',
              animation: 'slide_from_bottom',
              header: () => <CustomHeader navigation={navigation} title="Scorecard" />,
            })}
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
              animation: 'slide_from_bottom',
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
            name="PlayerDirectory" 
            component={PlayerDirectoryScreen} 
            options={{ 
              title: 'Players',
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
            name="TeamScorecard"
            component={TeamScorecardScreen}
            options={{
              title: 'Team Scorecard',
              presentation: 'card',
              animation: 'slide_from_right',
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
            name="DeleteAccount"
            component={DeleteAccountScreen}
            options={{
              title: 'Delete Account',
              animation: 'slide_from_bottom',
              presentation: 'modal',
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
            <ChatProvider>
              <AppContent />
            </ChatProvider>
          </MenuProvider>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  headerIcon: {
    fontSize: 22,
    backgroundColor: 'transparent',
    borderRadius: 0,
    paddingHorizontal: 4,
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#ff3b30',
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
  },
  backButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '400',
    backgroundColor: 'transparent',
    borderRadius: 0,
  },
});
