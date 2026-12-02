import 'dotenv/config';
import { app } from './app.js';

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Pi Name Finder API on http://localhost:${port}/api`));
