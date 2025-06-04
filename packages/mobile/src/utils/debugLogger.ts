/**
 * Debug logger utility for tracking component renders and potential text rendering issues
 */

export const logComponentRender = (componentName: string, props?: any) => {
  console.log(`[DEBUG] Rendering component: ${componentName}`);
  if (props) {
    try {
      // Log only non-function props to avoid circular references
      const simplifiedProps = Object.entries(props).reduce((acc, [key, value]) => {
        if (typeof value !== 'function') {
          // For objects, just log the type to avoid huge logs
          if (typeof value === 'object' && value !== null) {
            acc[key] = `[${Array.isArray(value) ? 'Array' : 'Object'}]`;
          } else {
            acc[key] = value;
          }
        }
        return acc;
      }, {} as Record<string, any>);
      
      console.log(`[DEBUG] ${componentName} props:`, JSON.stringify(simplifiedProps, null, 2));
    } catch (error) {
      console.log(`[DEBUG] Error logging props for ${componentName}:`, error);
    }
  }
};
