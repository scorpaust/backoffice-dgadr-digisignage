const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Add support for additional file extensions
config.resolver.assetExts.push(
  // Fonts
  "ttf",
  "otf",
  "woff",
  "woff2",
  // Images
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg"
);

// Enable source maps for better debugging
config.transformer.minifierConfig = {
  keep_fnames: true,
  mangle: {
    keep_fnames: true,
  },
};

// Ensure proper module resolution
config.resolver.platforms = ["ios", "android", "native", "web"];

// O "main" do mp4box 2.6.0 aponta para um ficheiro que não vem no pacote, e este
// Metro não lê "exports". O require.resolve do Node lê, e devolve o ficheiro certo.
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "mp4box") {
    return { type: "sourceFile", filePath: require.resolve("mp4box") };
  }
  const resolve = defaultResolveRequest ?? context.resolveRequest;
  return resolve(context, moduleName, platform);
};

module.exports = config;
