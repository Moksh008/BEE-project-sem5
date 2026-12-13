
module.exports = {
  rootDir: '..',

  testEnvironment: 'jsdom',

  testMatch: [
    '<rootDir>/jest/**/*.test.js',
    '<rootDir>/jest/**/*.test.jsx',
  ],

  transform: {
    '^.+\\.[tj]sx?$': [
      'babel-jest',
      {
        presets: [
          ['@babel/preset-env', { targets: { node: 'current' } }],
          ['@babel/preset-react', { runtime: 'automatic' }],
          '@babel/preset-typescript',
        ],
      },
    ],
  },

  setupFilesAfterEnv: ['<rootDir>/jest/setup.js'],

  moduleNameMapper: {
  '^@/(.*)$': '<rootDir>/client/src/$1',

  '^react$': '<rootDir>/client/node_modules/react',
  '^react/(.*)$': '<rootDir>/client/node_modules/react/$1',

  '^react-dom$': '<rootDir>/client/node_modules/react-dom',
  '^react-dom/(.*)$': '<rootDir>/client/node_modules/react-dom/$1',

  '^react-router-dom$': '<rootDir>/client/node_modules/react-router-dom',


  '\\.(css|less|scss|sass)$': '<rootDir>/jest/styleMock.cjs',
},

  clearMocks: true,
};
