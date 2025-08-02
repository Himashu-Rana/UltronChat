/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Essential to prevent errors with worker files
  transpilePackages: ['@xenova/transformers', 'comlink'],
  // Allow importing worker files
  outputFileTracingIncludes: {
    '/**': ['node_modules/@xenova/transformers/**/*'],
  },
  webpack: (config, { isServer }) => {
    // Support for web workers - only on client side
    if (!isServer) {
      config.resolve.fallback = {
        fs: false,
        path: false,
        crypto: false,
        os: false,
        module: false,
        stream: false,
        buffer: false,
        util: false,
      };

      // Handle transformers.js dynamic imports and exclude problematic dependencies
      config.externals = config.externals || [];
      config.externals.push({
        'sharp': false,
        'onnxruntime-node': false,
        '@xenova/transformers/node_modules/sharp': false,
      });

      // Ignore Sharp completely in browser builds
      config.resolve.alias = {
        ...config.resolve.alias,
        'sharp': false,
      };
    }

    // Transformers.js specific configuration
    config.resolve.alias = {
      ...config.resolve.alias,
      'transformers': '@xenova/transformers',
    };

    // Fix for transformers.js in workers
    config.module.rules.push({
      test: /\.m?js$/,
      resolve: {
        fullySpecified: false,
      },
    });

    // Enable top-level await and ES modules
    config.experiments = {
      ...config.experiments,
      topLevelAwait: true,
    };

    // Make the Worker output available under the module namespace
    config.output.globalObject = 'self';

    return config;
  },
};

module.exports = nextConfig;
