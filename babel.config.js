module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      [
        "module-resolver",
        {
          root: ["."],
          alias: {
            "@": "./",
          },
          extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
        },
      ],
      "react-native-reanimated/plugin",
    ],
    overrides: [
      {
        // O mp4box usa blocos "static {}", que o preset do Expo não converte.
        test: /node_modules[\\/]mp4box[\\/]/,
        plugins: ["@babel/plugin-transform-class-static-block"],
      },
    ],
  };
};
