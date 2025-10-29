import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { AdminService, Season, Course, Player, Team, PlayerSideGames } from '@saps-golf/shared';
import { useServiceFactory } from './ServiceContext';
import { AlertColor } from '@mui/material';

// Define notification state interface
interface NotificationState {
  show: boolean;
  message: string;
  severity: AlertColor;
}

// Define confirmation dialog state interface
interface ConfirmDialogState {
  open: boolean;
  title: string;
  content: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

// Define the context interface
interface AdminContextState {
  adminService: AdminService | null; // Allow null during initialization
  loading: boolean;
  setLoading: (loading: boolean) => void;
  notification: NotificationState;
  showNotification: (message: string, severity: AlertColor) => void;
  hideNotification: () => void;
  confirmDialog: ConfirmDialogState;
  showConfirmDialog: (title: string, content: string, confirmText?: string, cancelText?: string) => Promise<boolean>;
  hideConfirmDialog: () => void;
  handleConfirm: () => void;
  handleCancel: () => void;
  
  // Admin data
  seasons: Season[];
  courses: Course[];
  players: Player[];
  teams: Team[];
  playerSideGames: PlayerSideGames[];
  
  // Data operations
  fetchData: () => Promise<void>;
  handleDeleteItem: (id: string, type: string) => Promise<void>;
}

// Create the context
const AdminContext = createContext<AdminContextState | undefined>(undefined);

// Provider component
export const AdminProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const serviceFactory = useServiceFactory();
  const [loading, setLoading] = useState(false);
  
  // Initialize AdminService
  const [adminService, setAdminService] = useState<AdminService | null>(null);
  
  // Load AdminService asynchronously
  useEffect(() => {
    let isMounted = true;
    const initializeAdminService = async () => {
      try {
        const service = await serviceFactory.getAdminService();
        if (isMounted) {
          setAdminService(service);
        }
      } catch (error) {
        console.error('Error initializing AdminService:', error);
      }
    };
    
    initializeAdminService();
    
    return () => {
      isMounted = false;
    };
  }, [serviceFactory]);

  // Data state
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [playerSideGames, setPlayerSideGames] = useState<PlayerSideGames[]>([]);

  // Notification state
  const [notification, setNotification] = useState<NotificationState>({
    show: false,
    message: '',
    severity: 'success'
  });

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    content: '',
    onConfirm: () => {}
  });

  // Notification handlers
  const showNotification = useCallback((message: string, severity: AlertColor) => {
    setNotification({
      show: true,
      message,
      severity
    });
  }, []);

  const hideNotification = useCallback(() => {
    setNotification(prev => ({ ...prev, show: false }));
  }, []);

  // Confirmation dialog handlers
  const showConfirmDialog = useCallback((
    title: string, 
    content: string, 
    confirmText?: string, 
    cancelText?: string
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmDialog({
        open: true,
        title,
        content,
        confirmText: confirmText || 'Confirm',
        cancelText: cancelText || 'Cancel',
        onConfirm: () => {
          setConfirmDialog(prev => ({ ...prev, open: false }));
          resolve(true);
        },
        onCancel: () => {
          setConfirmDialog(prev => ({ ...prev, open: false }));
          resolve(false);
        }
      });
    });
  }, []);

  const hideConfirmDialog = useCallback(() => {
    setConfirmDialog(prev => ({ ...prev, open: false }));
  }, []);

  const handleConfirm = useCallback(() => {
    const { onConfirm } = confirmDialog;
    if (onConfirm) {
      onConfirm();
    }
  }, [confirmDialog]);

  const handleCancel = useCallback(() => {
    const { onCancel } = confirmDialog;
    if (onCancel) {
      onCancel();
    }
  }, [confirmDialog]);

  // Data fetching
  const fetchData = useCallback(async () => {
    if (!adminService) {
      console.error('AdminService not initialized');
      showNotification('Error: Service not ready', 'error');
      return;
    }
    
    setLoading(true);
    try {
      const seasonsResult = await adminService.getSeasons();
      if (seasonsResult.success) setSeasons(seasonsResult.data || []);
      
      const coursesResult = await adminService.getCourses();
      if (coursesResult.success) {
        setCourses(coursesResult.data || []);
      }
      
      const playersResult = await adminService.getPlayers();
      if (playersResult.success) setPlayers(playersResult.data || []);

      console.log('stide game service check');
      const sideGamesResult = await adminService.getPlayerSideGames();
      if (sideGamesResult.success) {
        setPlayerSideGames(sideGamesResult.data || []);
      }
      
      const teamsResult = await adminService.getTeams();
      if (teamsResult.success) setTeams(teamsResult.data || []);
    } catch (error) {
      showNotification('Error fetching data', 'error');
      console.error('Error fetching admin data:', error);
    } finally {
      setLoading(false);
    }
  }, [adminService, showNotification]);

  // Delete item handler
  const handleDeleteItem = useCallback(async (id: string, type: string) => {
    if (!adminService) {
      console.error('AdminService not initialized');
      showNotification('Error: Service not ready', 'error');
      return;
    }
    
    setLoading(true);
    
    try {
      let result;
      switch (type) {
        case 'player':
          result = await adminService.deletePlayer(id);
          break;
        case 'team':
          result = await adminService.deleteTeam(id);
          break;
        // TODO: Implement deleteSeason and deleteCourse in AdminService
        case 'season':
          throw new Error('Delete season functionality is not yet implemented');
        case 'course':
          throw new Error('Delete course functionality is not yet implemented');
        case 'tournament':
          throw new Error('Delete tournament functionality must be handled by the Tournaments component');
        default:
          throw new Error(`Unsupported delete type: ${type}`);
      }

      if (!result.success) {
        throw new Error(result.error?.message || `Failed to delete ${type}`);
      }
      
      await fetchData();
      showNotification(`${type.charAt(0).toUpperCase() + type.slice(1)} deleted successfully`, 'success');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : `Failed to delete ${type}`;
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminService, fetchData, showNotification]);

  // Load data on initialization
  React.useEffect(() => {
    if (adminService) {
      fetchData();
    }
  }, [adminService, fetchData]);

  // Context value
  const contextValue: AdminContextState = {
    adminService,
    loading,
    setLoading,
    notification,
    showNotification,
    hideNotification,
    confirmDialog,
    showConfirmDialog,
    hideConfirmDialog,
    handleConfirm,
    handleCancel,
    seasons,
    courses,
    players,
    teams,
    playerSideGames,
    fetchData,
    handleDeleteItem,
  };

  return (
    <AdminContext.Provider value={contextValue}>
      {children}
    </AdminContext.Provider>
  );
};

// Custom hook for using the admin context
export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (context === undefined) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
