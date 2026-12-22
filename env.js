// Loads .env into process.env before anything else runs.
try { process.loadEnvFile(); } catch { /* no .env file: use defaults */ }
