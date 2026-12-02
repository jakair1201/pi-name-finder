// Shared Postgres connection pool.
import 'dotenv/config';
import pg from 'pg';

// BIGINT (int8) columns come back as strings by default. Positions stay far below
// 2^53, so it's safe to parse them as plain numbers.
pg.types.setTypeParser(20, v => Number(v));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://pi:pi@localhost:5432/pi',
  max: 10,
});
