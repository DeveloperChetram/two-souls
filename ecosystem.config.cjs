module.exports = {
  apps: [
    {
      name: 'two-souls',
      cwd: './server',
      script: 'dist/server/src/main.js',
      instances: 1, // Keep 1 in fork mode so active rooms stay in shared RoomMemoryService RAM
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
