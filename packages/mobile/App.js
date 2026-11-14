import React, { useState, useEffect, useRef } from 'react';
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
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Calendar from 'expo-calendar';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ThemeProvider, useTheme } from './src/contexts/ThemeContext';
import { HorizontalScorecardView } from './src/components/golf/HorizontalScorecardView';
import LoginScreen from './src/components/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import RulesAndBylawsScreen from './src/screens/RulesAndBylawsScreen';
import DocumentDetailScreen from './src/screens/DocumentDetailScreen';
import LeaderboardScreen from './src/screens/LeaderboardScreen';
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
import TournamentDraftScreen from './src/screens/TournamentDraftScreen';
import TournamentScorecardScreen from './src/screens/TournamentScorecardScreen';
import TeamScorecardScreen from './src/screens/TeamScorecardScreen';
import PlayingGroupScorecardScreen from './src/screens/PlayingGroupScorecardScreen';
import PlayerDirectoryScreen from './src/screens/PlayerDirectoryScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import FeedbackScreen from './src/screens/FeedbackScreen';
import SeasonSignupScreen from './src/screens/SeasonSignupScreen';
import PlayerSetupScreen from './src/screens/PlayerSetupScreen';
import NotificationTestScreen from './src/screens/NotificationTestScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import MoreScreen from './src/screens/MoreScreen';
import WeeklyTeeSheetScreen from './src/screens/WeeklyTeeSheetScreen';
import ScheduleScreen from './src/screens/ScheduleScreen';
import GpsRoundScreen from './src/screens/GpsRoundScreen';
import GpsHoleScreen from './src/screens/GpsHoleScreen';
import HoleMapScreen from './src/screens/HoleMapScreen';
import GpsRoundScorecardScreen from './src/screens/GpsRoundScorecardScreen';
import IndexPerformanceScreen from './src/screens/IndexPerformanceScreen';
import MessageBanner from './src/components/MessageBanner';
import AppUpdateBanner from './src/components/AppUpdateBanner';
import ForceUpdateGate from './src/components/ForceUpdateGate';
import { CommonStyles } from './src/styles/CommonStyles';
import { ROOT_TAB_SCREENS } from './src/navigation/rootScreens';
import { AdminModeToggle } from './src/components/common/AdminModeToggle';
import { navigationRef, navigateToScreen } from './src/navigation/navigationRef';
import { Provider as PaperProvider } from 'react-native-paper';
import { ChatProvider, useChatContext } from './src/contexts/ChatContext';
import { notificationService } from './src/services/notificationService';
import { supabase } from './src/config/supabase';
import { getApp } from '@react-native-firebase/app';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider } from '@react-native-firebase/app-check';
import { TouchableOpacity } from 'react-native';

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
const Tab = createBottomTabNavigator();

// ScoringScreen wrapper for stack navigation
function ScoringScreenWrapper({ route, navigation }) {
  const { match, readOnly = false } = route.params;
  // Support readOnly passed either as route param or inside match object
  const effectiveReadOnly = readOnly || match?.readOnly || false;

  const handleClose = () => {
    navigation.goBack();
  };

  return (
    <ScoringScreen
      match={match}
      onClose={handleClose}
      readOnly={effectiveReadOnly} // Pass read-only flag to ScoringScreen
    />
  );
}

// Custom header component to replace native iOS header
function CustomHeader({ navigation, title, showBack = true }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <View style={[
      customHeaderStyles.container,
      { paddingTop: insets.top + 8, backgroundColor: colors.headerBackground },
    ]}>
      <View style={customHeaderStyles.left}>
        {showBack && (
          <Text onPress={() => navigation.goBack()} style={[customHeaderStyles.backButton, { color: colors.headerText }]} accessibilityLabel="Back">
            ❮
          </Text>
        )}
      </View>
      <View style={customHeaderStyles.center}>
        <Text style={[customHeaderStyles.title, { color: colors.headerText }]} numberOfLines={1} ellipsizeMode="tail">
          {title}
        </Text>
      </View>
      <View style={customHeaderStyles.right}>
        {/* Admin toggle lives inline in the header (admins only — renders null
            otherwise) so it never floats over the chat/notification buttons or
            a banner's close button. */}
        <AdminModeToggle size="sm" />
        <ChatHeaderButton />
        <NotificationsHeaderButton />
      </View>
    </View>
  );
}

// Impersonation banner component to show below header
function ImpersonationBanner() {
  const { isImpersonating, impersonatedPlayer, stopImpersonating } = useAuth();
  
  if (!isImpersonating || !impersonatedPlayer) {
    return null;
  }
  
  return (
    <TouchableOpacity 
      style={impersonationStyles.banner}
      onPress={stopImpersonating}
      activeOpacity={0.8}
    >
      <Text style={impersonationStyles.text}>
        👁 Viewing as {impersonatedPlayer.name}
      </Text>
      <Text style={impersonationStyles.close}>✕</Text>
    </TouchableOpacity>
  );
}

const impersonationStyles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ff9800',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  text: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  close: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 4,
  },
});

const customHeaderStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontSize: 24,
    fontWeight: '400',
    paddingHorizontal: 8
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
    <Text onPress={() => navigation.goBack()} style={styles.backButtonText} accessibilityLabel={label}>❮</Text>
  );
}

// Notifications bell button for native headers
function NotificationsHeaderButton() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const { colors } = useTheme();
  const [unreadCount, setUnreadCount] = useState(0);
  const channelInstanceId = useRef(`header-${Math.random().toString(36).slice(2, 10)}`);

  useEffect(() => {
    if (!user?.id) return;
    
    const fetchUnread = async () => {
      const count = await notificationService.getUnreadCount(user.id);
      setUnreadCount(count || 0);
    };
    
    fetchUnread();
    
    // Subscribe to notification changes
    const channelName = `header-notifications-${user.id}-${channelInstanceId.current}`;
    const subscription = supabase
      .channel(channelName)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `player_id=eq.${user.id}`,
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
      onPress={() => navigateToScreen('Notifications')}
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

// ---------------------------------------------------------------------------
// Shared screen options for all tab-nested stacks
// ---------------------------------------------------------------------------

const SCREEN_TITLES = {
  Dashboard: 'SAPS Golf',
  Leaderboard: 'Standings',
  Team: 'My Team',
  More: 'More',
  Tournaments: 'Tournaments',
  TournamentDetails: 'Tournament',
  TournamentDraft: 'Draft',
  TournamentScorecard: 'Match Scorecard',
  TeamsBrowser: 'Teams',
  TeamResults: 'Team Results',
  DraftStatus: 'Draft Status',
  DraftPicker: 'Pick Player',
  DraftResults: 'Draft Results',
  TeamScorecard: 'Team Scorecard',
  PlayerDirectory: 'Players',
  PlayerDetails: 'Player',
  DocumentDetail: 'Document',
  DeleteAccount: 'Delete Account',
  NotificationTest: 'Notification Test',
  RulesAndBylaws: 'Rules & Bylaws',
  SeasonSignup: 'Season Signup',
  Feedback: 'Send Feedback',
  Notifications: 'Notifications',
  WeeklyTeeSheet: 'Weekly Tee Sheet',
  Schedule: 'Season Schedule',
  PlayingGroupScorecard: 'Hole-by-Hole Scoring',
  GpsRound: 'Start a Round',
  GpsHole: 'GPS Distance',
  HoleMap: 'Hole Map',
  GpsScorecard: 'Scorecard',
};

// Shared screenOptions factory for every tab stack — receives current theme colors
const makeTabStackScreenOptions = (colors) => ({ navigation, route }) => ({
  headerShown: true,
  header: () => (
    <CustomHeader
      navigation={navigation}
      title={SCREEN_TITLES[route.name] ?? route.name}
      showBack={!ROOT_TAB_SCREENS.has(route.name)}
    />
  ),
  animation: 'slide_from_right',
  contentStyle: { backgroundColor: colors.backgroundSecondary },
});

// ---------------------------------------------------------------------------
// Per-tab stack navigators
// ---------------------------------------------------------------------------

function HomeStack() {
  const { colors } = useTheme();
  return (
    <Stack.Navigator screenOptions={makeTabStackScreenOptions(colors)}>
      <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ gestureEnabled: false }} />
      {/* Match scoring - used by Dashboard next match card */}
      <Stack.Screen name="ScoringScreen" component={ScoringScreenWrapper} options={{ headerShown: false }} />
      {/* Team results - used by Dashboard last match card */}
      <Stack.Screen name="TeamResults" component={TeamResultsScreen} />
      {/* WeeklyTeeSheet moved to TeeSheetTab - kept here for cross-tab navigation */}
      <Stack.Screen name="WeeklyTeeSheet" component={WeeklyTeeSheetScreen} />
      <Stack.Screen name="Tournaments" component={TournamentsScreen} />
      <Stack.Screen name="TournamentDetails" component={TournamentDetailsScreen} />
      <Stack.Screen name="TournamentDraft" component={TournamentDraftScreen} />
      <Stack.Screen name="TournamentScorecard" component={TournamentScorecardScreen} />
      <Stack.Screen name="DraftStatus" component={DraftStatusScreen} />
      <Stack.Screen name="DraftPicker" component={DraftPickerScreen} />
      <Stack.Screen name="DraftResults" component={DraftResultsScreen} />
      <Stack.Screen name="PlayerDetails" component={PlayerDetailsScreen} />
      {/* Cross-tab targets: Dashboard and TournamentDetails navigate to these */}
      <Stack.Screen name="PlayingGroupScorecard" component={PlayingGroupScorecardScreen} />
      <Stack.Screen name="TeamScorecard" component={TeamScorecardScreen} />
      <Stack.Screen name="TeamsBrowser" component={TeamsBrowserScreen} />
      <Stack.Screen name="Team" component={TeamScreen} />
    </Stack.Navigator>
  );
}

function TeeSheetStack() {
  const { colors } = useTheme();
  return (
    <Stack.Navigator screenOptions={makeTabStackScreenOptions(colors)}>
      <Stack.Screen name="WeeklyTeeSheet" component={WeeklyTeeSheetScreen} options={{ title: 'Tee Sheet' }} />
      <Stack.Screen name="Schedule" component={ScheduleScreen} options={{ title: 'Season Schedule' }} />
      {/* Cross-tab navigation targets */}
      <Stack.Screen name="PlayerDetails" component={PlayerDetailsScreen} />
    </Stack.Navigator>
  );
}

function StandingsStack() {
  const { colors } = useTheme();
  return (
    <Stack.Navigator screenOptions={makeTabStackScreenOptions(colors)}>
      <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
      <Stack.Screen name="IndexPerformance" component={IndexPerformanceScreen} options={{ title: 'Index Performance' }} />
      <Stack.Screen name="PlayerDetails" component={PlayerDetailsScreen} />
    </Stack.Navigator>
  );
}

function TeamStack() {
  const { colors } = useTheme();
  return (
    <Stack.Navigator screenOptions={makeTabStackScreenOptions(colors)}>
      <Stack.Screen name="Team" component={TeamScreen} />
      <Stack.Screen name="TeamsBrowser" component={TeamsBrowserScreen} />
      <Stack.Screen name="TeamResults" component={TeamResultsScreen} />
      <Stack.Screen name="TeamScorecard" component={TeamScorecardScreen} />
      <Stack.Screen name="PlayerDetails" component={PlayerDetailsScreen} />
    </Stack.Navigator>
  );
}

function MoreStack() {
  const { colors } = useTheme();
  return (
    <Stack.Navigator screenOptions={makeTabStackScreenOptions(colors)}>
      <Stack.Screen name="More" component={MoreScreen} />
      <Stack.Screen name="Tournaments" component={TournamentsScreen} />
      <Stack.Screen name="TournamentDetails" component={TournamentDetailsScreen} />
      <Stack.Screen name="TournamentDraft" component={TournamentDraftScreen} />
      <Stack.Screen name="PlayingGroupScorecard" component={PlayingGroupScorecardScreen} />
      <Stack.Screen name="TeamScorecard" component={TeamScorecardScreen} />
      <Stack.Screen name="TournamentScorecard" component={TournamentScorecardScreen} />
      <Stack.Screen name="PlayerDirectory" component={PlayerDirectoryScreen} />
      <Stack.Screen name="IndexPerformance" component={IndexPerformanceScreen} options={{ title: 'Index Performance' }} />
      <Stack.Screen name="PlayerDetails" component={PlayerDetailsScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="RulesAndBylaws" component={RulesAndBylawsScreen} />
      <Stack.Screen name="DocumentDetail" component={DocumentDetailScreen} />
      <Stack.Screen name="Feedback" component={FeedbackScreen} />
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
      <Stack.Screen name="NotificationTest" component={NotificationTestScreen} />
      <Stack.Screen name="SeasonSignup" component={SeasonSignupScreen} />
      <Stack.Screen name="GpsRound" component={GpsRoundScreen} options={{ title: 'Start a Round' }} />
      <Stack.Screen name="GpsHole" component={GpsHoleScreen} options={{ title: 'GPS Distance' }} />
      <Stack.Screen name="GpsScorecard" component={GpsRoundScorecardScreen} options={{ title: 'Scorecard' }} />
    </Stack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Bottom tab navigator
// ---------------------------------------------------------------------------

function MainTabs() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [moreTabBadge, setMoreTabBadge] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    notificationService.getUnreadCount(user.id).then(n => setMoreTabBadge(n || 0));
    const sub = supabase
      .channel(`more-tab-badge-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `player_id=eq.${user.id}` }, () => {
        notificationService.getUnreadCount(user.id).then(n => setMoreTabBadge(n || 0));
      })
      .subscribe();
    return () => supabase.removeChannel(sub);
  }, [user?.id]);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.tabBarActive,
        tabBarInactiveTintColor: colors.tabBarInactive,
        tabBarStyle: {
          backgroundColor: colors.tabBarBackground,
          borderTopColor: colors.tabBarBorder,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '500',
          marginBottom: 2,
        },
        tabBarIcon: ({ focused, color }) => {
          const icons = {
            HomeTab:      focused ? 'home'                          : 'home-outline',
            TeeSheetTab:  focused ? 'calendar'                      : 'calendar-outline',
            StandingsTab: focused ? 'trophy'                        : 'trophy-outline',
            TeamTab:      focused ? 'people'                        : 'people-outline',
            MoreTab:      focused ? 'ellipsis-horizontal-circle'    : 'ellipsis-horizontal-circle-outline',
          };
          return <Ionicons name={icons[route.name]} size={24} color={color} />;
        },
      })}
    >
      <Tab.Screen name="HomeTab"      component={HomeStack}      options={{ title: 'Home' }} />
      <Tab.Screen name="TeeSheetTab"  component={TeeSheetStack}  options={{ title: 'Tee Sheet' }} />
      <Tab.Screen name="StandingsTab" component={StandingsStack} options={{ title: 'Standings' }} />
      <Tab.Screen name="TeamTab"      component={TeamStack}      options={{ title: 'Team' }} />
      <Tab.Screen name="MoreTab"      component={MoreStack}      options={{ title: 'More', tabBarBadge: moreTabBadge > 0 ? moreTabBadge : undefined }} />
    </Tab.Navigator>
  );
}

// Main App component that handles authentication state
function AppContent() {
  const { user, player, playerData, isLoading, isLinked, isAdmin, adminModeEnabled } = useAuth();
  const { colors, isDark } = useTheme();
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

  // Request calendar permission on app init (once per session)
  useEffect(() => {
    if (user && isLinked && player?.id) {
      requestCalendarPermissionOnInit();
    }
  }, [user, isLinked, player?.id]);

  const requestCalendarPermissionOnInit = async () => {
    try {
      const { status } = await Calendar.getCalendarPermissionsAsync();
      if (status === 'undetermined') {
        // Only request if not yet determined - don't bug user if they already denied
        await Calendar.requestCalendarPermissionsAsync();
      }
    } catch (error) {
      console.log('Calendar permission error:', error);
    }
  };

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
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={CommonStyles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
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
              headerShown: false,
              gestureEnabled: false,
              contentStyle: { backgroundColor: colors.backgroundSecondary },
            }}
          >
            <Stack.Screen name="PlayerSetup" component={PlayerSetupScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* Mobile update banner — shows when installed app is behind app_releases.latest_version */}
      <AppUpdateBanner />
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
        {/* Root stack: tabs live here; ScoringScreen floats above as a full-screen modal */}
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="MainTabs" component={MainTabs} />
          <Stack.Screen
            name="ScoringScreen"
            component={ScoringScreenWrapper}
            options={{
              headerShown: false,
              presentation: 'fullScreenModal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="HoleMap"
            component={HoleMapScreen}
            options={{ title: 'Hole Map', presentation: 'modal', headerShown: true }}
          />
        </Stack.Navigator>
      </NavigationContainer>

      {/* Blocking force-update gate — overlays everything when the installed
          build is below app_releases.min_version. Renders null otherwise. */}
      <ForceUpdateGate />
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
      <ThemeProvider>
        <PaperProvider>
          <AuthProvider>
            <ChatProvider>
              <AppContent />
            </ChatProvider>
          </AuthProvider>
        </PaperProvider>
      </ThemeProvider>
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
    backgroundColor: '#ff3b30', // system notification red — intentionally static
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
