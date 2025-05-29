import React, { createContext, ReactNode, useEffect, useState } from 'react';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

interface NetInfoContextType {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
  type: string | null;
}

const defaultNetInfoState: NetInfoContextType = {
  isConnected: null,
  isInternetReachable: null,
  type: null,
};

export const NetInfoContext = createContext<NetInfoContextType>(defaultNetInfoState);

interface NetInfoProviderProps {
  children: ReactNode;
}

export const NetInfoProvider: React.FC<NetInfoProviderProps> = ({ children }) => {
  const [networkState, setNetworkState] = useState<NetInfoContextType>(defaultNetInfoState);

  useEffect(() => {
    // Subscribe to network state updates
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      setNetworkState({
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
        type: state.type,
      });
    });

    // Initial check
    NetInfo.fetch().then((state: NetInfoState) => {
      setNetworkState({
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
        type: state.type,
      });
    });

    // Cleanup subscription on unmount
    return () => {
      unsubscribe();
    };
  }, []);

  return (
    <NetInfoContext.Provider value={networkState}>
      {children}
    </NetInfoContext.Provider>
  );
};

// Utility hook to use the network status
export const useNetworkStatus = () => {
  const context = React.useContext(NetInfoContext);
  if (context === undefined) {
    throw new Error('useNetworkStatus must be used within a NetInfoProvider');
  }
  return context;
};
