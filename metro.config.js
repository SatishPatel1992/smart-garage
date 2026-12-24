const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The app only uses Ionicons. Keep the other icon fonts out of the native bundle.
const unusedIconFonts =
  /@expo[\\/]vector-icons[\\/]build[\\/]vendor[\\/]react-native-vector-icons[\\/]Fonts[\\/](?!Ionicons\.ttf$).+\.ttf$/;

const existingBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlockList)
    ? existingBlockList
    : existingBlockList
      ? [existingBlockList]
      : []),
  unusedIconFonts,
];

module.exports = config;
