// Custom Expo plugin: strip x86/x86_64 native libs from APK
// Saves ~35-40MB. Only arm64-v8a + armeabi-v7a included.
const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withAndroidABIFilter(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const gradlePath = path.join(cfg.modRequest.platformProjectRoot, 'app', 'build.gradle');
      if (fs.existsSync(gradlePath)) {
        let contents = fs.readFileSync(gradlePath, 'utf-8');
        if (!contents.includes('abiFilters')) {
          contents = contents.replace(
            /(android\s*\{)/,
            '$1\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging true\n        }\n        exclude "lib/x86/**", "lib/x86_64/**"\n    }'
          );
          fs.writeFileSync(gradlePath, contents);
        }
      }
      return cfg;
    },
  ]);
};
