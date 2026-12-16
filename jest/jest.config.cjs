module.exports = {
  rootDir: '..',

  // Client component tests run in jsdom; server tests opt into node via a docblock.
  testEnvironment: 'jsdom',

  testMatch: [
    '<rootDir>/jest/**/*.test.js',
    '<rootDir>/jest/**/*.test.jsx',
    '<rootDir>/jest/**/*.test.ts',
    '<rootDir>/jest/**/*.test.tsx',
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

    // Server deps live in server/node_modules (server is not a root workspace).
    '^mongoose$': '<rootDir>/server/node_modules/mongoose',

    // Server TypeScript files import local modules with a ".js" suffix.
    '^(\\.{1,2}/.*)\\.js$': '$1',

    '\\.(css|less|scss|sass)$': '<rootDir>/jest/styleMock.cjs',
  },

  clearMocks: true,
};
