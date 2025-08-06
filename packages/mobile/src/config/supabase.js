import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../shared/src/services/mobileAuthService';
import { createAuthService } from '../../../shared/src/services/authService';
import { ServiceFactory } from '../../../shared/src/services/serviceFactory';

// Export the shared Supabase client (already configured for mobile)
export { supabase };

// Create auth service using shared services
export const authService = createAuthService(supabase);

// Create service factory for accessing all shared services
export const serviceFactory = new ServiceFactory(supabase);

// Export player service for easy access
export const playerService = serviceFactory.getPlayerService();

export default supabase;
