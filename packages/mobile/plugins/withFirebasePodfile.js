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

        // Inject FIRRecaptchaProvider.m patch into post_install hook.
        // FirebaseAppCheck 12.15.0 references GACRecaptchaProvider (Swift class
        // in AppCheckCore) whose ObjC bridging header is not generated under
        // static linkage, breaking the iOS build. iOS App Check uses App Attest
        // (not reCAPTCHA), so this code path is unused — safe to stub.
        const patchMarker = 'SAPSGOLF_RECAPTCHA_PATCH';
        if (!podfileContent.includes(patchMarker)) {
          const patchSnippet = `
    # ${patchMarker}: Patch FirebaseAppCheck 12.15.0 FIRRecaptchaProvider.m
    # (GACRecaptchaProvider symbol unavailable under static linkage).
    # Safe to stub because iOS App Check uses App Attest.
    recaptcha_file = File.join(__dir__, 'Pods/FirebaseAppCheck/FirebaseAppCheck/Sources/RecaptchaProvider/FIRRecaptchaProvider.m')
    if File.exist?(recaptcha_file)
      File.chmod(0644, recaptcha_file) rescue nil
      contents = File.read(recaptcha_file)
      unless contents.include?('// SAPSGOLF_PATCHED')
        patched = <<~OBJC
          // SAPSGOLF_PATCHED: reCAPTCHA path stubbed because iOS uses App Attest.
          #import "FirebaseAppCheck/Sources/Public/FirebaseAppCheck/FIRRecaptchaProvider.h"
          #import "FirebaseAppCheck/Sources/RecaptchaProvider/FIRRecaptchaProvider+Internal.h"

          @implementation FIRRecaptchaProvider
          + (BOOL)isSupported { return NO; }
          - (nullable instancetype)initWithApp:(FIRApp *)app { return nil; }
          - (void)getTokenWithCompletion:(void (^)(FIRAppCheckToken * _Nullable, NSError * _Nullable))handler {
            if (handler) {
              handler(nil, [NSError errorWithDomain:@"FIRRecaptchaProvider" code:-1
                userInfo:@{NSLocalizedDescriptionKey: @"reCAPTCHA not supported on iOS"}]);
            }
          }
          - (void)getLimitedUseTokenWithCompletion:(void (^)(FIRAppCheckToken * _Nullable, NSError * _Nullable))handler {
            if (handler) {
              handler(nil, [NSError errorWithDomain:@"FIRRecaptchaProvider" code:-1
                userInfo:@{NSLocalizedDescriptionKey: @"reCAPTCHA not supported on iOS"}]);
            }
          }
          @end
        OBJC
        File.write(recaptcha_file, patched)
        Pod::UI.puts "✅ Patched FIRRecaptchaProvider.m (SAPSGOLF_PATCHED)"
      end
    end
`;

          // Insert just before the closing `end` of the post_install block.
          // Match the react_native_post_install(...) call's closing `)` then
          // append our snippet before the matching `end`.
          const postInstallRegex = /(post_install do \|installer\|[\s\S]*?react_native_post_install\([\s\S]*?\)\s*)(\n\s*end)/m;
          if (postInstallRegex.test(podfileContent)) {
            podfileContent = podfileContent.replace(postInstallRegex, `$1\n${patchSnippet}$2`);
          } else {
            // Fallback: append a new post_install block before the target's `end`
            const targetEndRegex = /(\n\s*end\s*\n?\s*)$/;
            podfileContent = podfileContent.replace(
              targetEndRegex,
              `\n  post_install do |installer|${patchSnippet}  end\n$1`
            );
          }
        }
        
        fs.writeFileSync(podfilePath, podfileContent);
      }
      
      return config;
    },
  ]);
};
