const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withFirebasePodfile(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      
      if (fs.existsSync(podfilePath)) {
        let podfileContent = fs.readFileSync(podfilePath, 'utf-8');
        
        // Add use_modular_headers! for GoogleUtilities if not already present
        if (!podfileContent.includes('use_modular_headers!')) {
          // Find the target section and add modular headers configuration
          const targetRegex = /(target ['"].*['"] do)/;
          if (targetRegex.test(podfileContent)) {
            podfileContent = podfileContent.replace(
              targetRegex,
              `$1\n  use_modular_headers!\n`
            );
          }
        }
        
        // Ensure GoogleUtilities has modular headers enabled
        if (!podfileContent.includes("pod 'GoogleUtilities', :modular_headers => true")) {
          // Add before the end of the file
          const insertPoint = podfileContent.lastIndexOf('end');
          if (insertPoint !== -1) {
            const beforeEnd = podfileContent.substring(0, insertPoint);
            const afterEnd = podfileContent.substring(insertPoint);
            
            // Only add if not already present
            if (!beforeEnd.includes('GoogleUtilities')) {
              podfileContent = beforeEnd + 
                "\n  # Enable modular headers for Firebase dependencies\n" +
                "  pod 'GoogleUtilities', :modular_headers => true\n\n" +
                afterEnd;
            }
          }
        }
        
        fs.writeFileSync(podfilePath, podfileContent);
      }
      
      return config;
    },
  ]);
};
