import "../config/env";

import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// =====================================
// CONEXIÓN POSTGRESQL
// =====================================

const pool = new Pool({
  host: process.env.POSTGRES_HOST || "localhost",
  port: Number(process.env.POSTGRES_PORT) || 5432,
  database: process.env.POSTGRES_DB,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});

// =====================================
// DRIZZLE ORM
// =====================================

export const drizzleDb = drizzle({
  client: pool,
  schema,
});


export type DbTransaction = Parameters<
  Parameters<typeof drizzleDb.transaction>[0]
>[0];

export type DbExecutor = Pick<
  typeof drizzleDb,
  "select" | "insert"
>;

// =====================================
// POOL POSTGRESQL
// =====================================

export default pool;