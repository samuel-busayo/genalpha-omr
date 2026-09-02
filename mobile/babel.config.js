module.exports = function (api) {
  api.cache(true);
  
  const isTest = process.env.NODE_ENV === 'test' || process.env.BABEL_ENV === 'test';

  if (isTest) {
    return {
      presets: ['babel-preset-expo'],
      plugins: [],
    };
  }

  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
    ],
    plugins: [
      // NativeWind must be first
      'nativewind/babel',
      // Reanimated must be last
      'react-native-reanimated/plugin',
    ],
  };
};
