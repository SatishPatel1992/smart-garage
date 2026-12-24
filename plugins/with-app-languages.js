const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// with-app-languages';

/** Keep only the listed locale strings from Android libraries in release builds. */
module.exports = function withAppLanguages(config, { languages = ['en'] } = {}) {
  if (!Array.isArray(languages) || languages.length === 0) {
    throw new Error('with-app-languages: pass at least one language code, for example ["en"]');
  }

  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-app-languages: expected android/app/build.gradle written in Groovy');
    }

    if (!cfg.modResults.contents.includes(MARKER)) {
      const list = languages.map((code) => `"${code}"`).join(', ');
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /defaultConfig\s*\{/,
        (match) => `${match}\n        resourceConfigurations += [${list}] ${MARKER}`,
      );
    }

    return cfg;
  });
};
