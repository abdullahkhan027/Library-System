import express from 'express';
import cors from 'cors';
import { initDatabases, closeAllDatabases } from '../main/database/connection';
import { registerRoutes } from './routes';

const app = express();
const PORT = 3000;

app.use(cors({
  origin: (origin, callback) => {
    // Electron file:// pages send an opaque/null origin; the dev server is local too.
    // Any other website must not be able to talk to the API.
    if (!origin || origin === 'null' || origin === 'http://localhost:5174') {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Library-Id'],
}));
app.use(express.json({ limit: '25mb' }));

export function startServer(dbAlreadyInitialized = false): Promise<any> {
  return new Promise((resolve, reject) => {
    try {
      // Only init DB if the main process hasn't done it yet
      if (!dbAlreadyInitialized) {
        initDatabases();
      }
      
      // Register routes (idempotent — creates routes on the same app instance)
      registerRoutes(app);

      // Catch-all 404: return JSON instead of HTML
      app.use((_req, res) => {
        res.status(404).json({ success: false, error: 'Route not found' });
      });

      // Global error handler: return JSON instead of HTML
      app.use((err: any, _req: any, res: any, _next: any) => {
        console.error('[Server] Unhandled error:', err);
        res.status(500).json({ success: false, error: err.message || 'Internal server error' });
      });
      
      const server = app.listen(PORT, () => {
        console.log(`[Server] Madrasa Library API running on http://localhost:${PORT}`);
        resolve(server);
      });
      server.on('error', (e: any) => {
        console.error('[Server] Failed to listen:', e);
        reject(e);
      });
    } catch (e) {
      console.error('[Server] Failed to initialize:', e);
      reject(e);
    }
  });
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down server...');
  closeAllDatabases();
  process.exit(0);
});

// If running directly via tsx/node (not inside Electron), start immediately
let _isElectron = false;
try { _isElectron = !!require('electron'); } catch {}
if (require.main === module && !_isElectron) {
  startServer();
}
