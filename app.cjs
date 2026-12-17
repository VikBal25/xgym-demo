process.env.XGYM_PROD = process.env.XGYM_PROD || '1';
import('./server/index.js').catch((e) => { console.error(e); process.exit(1); });
