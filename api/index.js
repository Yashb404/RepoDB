// Vercel serverless entry. vercel.json rewrites /api/* here; Express routes by the original path.
// It imports the compiled server (server/dist), which the root build produces before functions are bundled.
import { createApp } from '../server/dist/app.js';
import { loadConfig } from '../server/dist/config.js';

export default createApp(loadConfig());
