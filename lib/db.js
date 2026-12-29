import mysql from "mysql2/promise";
import { URL } from "node:url";

let pool;

function isTiDB(host) {
  return /tidbcloud\.com$/i.test(host || "");
}

function buildConfig() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const u = new URL(url);
    if (!u.hostname) throw new Error("DATABASE_URL missing host");
    const host = u.hostname;
    const port = Number(u.port || 3306);
    const user = decodeURIComponent(u.username || "");
    const password = decodeURIComponent(u.password || "");
    const database = (u.pathname || "").replace(/^\//, "") || process.env.DB_NAME;
    if (!user || !database) throw new Error("DATABASE_URL missing user or database");
    const cfg = { host, port, user, password, database, dateStrings: true, connectionLimit: 5 };
    if (isTiDB(host)) {
      cfg.ssl = { rejectUnauthorized: true };
    }
    return cfg;
  }
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT || 3306);
  if (isTiDB(host) && !process.env.DATABASE_URL) {
    throw new Error("TiDB host requires DATABASE_URL");
  }
  return {
    host,
    port,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "ok_credit_v1",
    dateStrings: true,
    connectionLimit: 5,
  };
}

export function db() {
  if (!pool) {
    const cfg = buildConfig();
    pool = mysql.createPool(cfg);
  }
  return pool;
}

export function resetPool() {
  if (pool) {
    pool.end().catch(() => {});
    pool = null;
  }
}
