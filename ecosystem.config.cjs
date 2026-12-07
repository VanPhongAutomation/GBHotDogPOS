module.exports = {
  apps: [
    {
      name: 'gb-hotdog',
      script: 'server/src/index.js',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        HOST: '0.0.0.0',
        PORT: 3005,
      },
    },
  ],
};
