// New migration uses components from specific module folders
// and the AdminContext provider instead of these legacy components
// These will remain until migration is complete
export { default as AdminTabs } from './AdminTabs';
export { default as AdminToolbar } from './AdminToolbar';
export { default as AdminNotification } from './AdminNotification';

// Note: AdminPage.tsx has been removed as it's been replaced by pages/Admin.tsx with the AdminContext

// Layout components
export { default as AdminLayout } from './layout/AdminLayout';

// Common components
export { default as NotificationHandler } from './common/NotificationHandler';
export { default as ConfirmDialog } from './common/ConfirmDialog';

// Feature modules
export { default as SeasonManagement } from './modules/seasons/SeasonManagement';
export { default as CourseManagement } from './modules/courses/CourseManagement';
export { default as ScheduleManagement } from './modules/schedule/ScheduleManagement';
export { default as PlayerManagement } from './modules/players/PlayerManagement';
export { default as TeamManagement } from './modules/teams/TeamManagement';
export { default as TestDataTools } from './modules/tools/TestDataTools';
