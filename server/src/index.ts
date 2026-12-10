// Local development entry point. Vercel uses api/index.js instead.
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
createApp(config).listen(config.PORT, () => {
  console.log(`API listening on http://localhost:${config.PORT}`);
});
