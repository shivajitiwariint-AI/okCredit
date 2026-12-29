import dotenv from "dotenv";
import mysql from "mysql2/promise";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { createHash, randomUUID, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
dotenv.config({ path: ".env.local" });
const database = process.argv[2];
const {
  DB_HOST: host = "127.0.0.1",
  DB_PORT: port = "3306",
  DB_USER: user = "root",
  DB_PASSWORD: password = "",
} = process.env;
if (
  !["127.0.0.1", "localhost"].includes(host) ||
  !["ok_credit_v1_test", "ok_credit_v1"].includes(database)
)
  throw Error("Specify a local Khata database");
const c = await mysql.createConnection({
  host,
  port,
  user,
  password,
  database,
  dateStrings: true,
});
const rows = async (sql) => (await c.query(sql))[0];
const columns = async (table) =>
  (await rows("SHOW COLUMNS FROM " + table)).map((r) => r.Field);
const digest = (values) =>
  createHash("sha256").update(JSON.stringify(values)).digest("hex");
async function snapshot() {
  const result = {};
  for (const table of [
    "users",
    "sessions",
    "parties",
    "transactions",
    "ledger_revision",
  ]) {
    const fields = (await columns(table)).filter(
      (v) =>
        ![
          "ledger_version",
          "payment_mode",
          "reference_no",
          "recorded_at",
          "counterparty_id",
          "counterparty_name",
          "counterparty_mobile",
          "payment_purpose",
          "property_project",
        ].includes(v),
    );
    const list = await rows(
      "SELECT " + fields.join(",") + " FROM " + table + " ORDER BY id",
    );
    result[table] = { count: list.length, sha256: digest(list) };
  }
  return result;
}
try {
  if (
    !(await columns("parties")).includes("user_id") ||
    !(await columns("transactions")).includes("user_id")
  )
    throw Error("Run legacy owner migration first");
  if (process.argv.includes("--fixture")) {
    if (database !== "ok_credit_v1_test")
      throw Error("Only seed the test database");
    const owner = randomUUID(),
      party = randomUUID();
    await c.beginTransaction();
    await c.execute(
      "INSERT INTO users(id,full_name,email,mobile,password_hash) VALUES(?,?,?,?,?)",
      [
        owner,
        "Pre-migration fixture",
        owner + "@example.invalid",
        owner,
        await bcrypt.hash(randomBytes(24).toString("hex"), 10),
      ],
    );
    await c.execute(
      "INSERT INTO parties(id,user_id,name,kind) VALUES(?,?,?,'Customer')",
      [party, owner, "Sample before migration"],
    );
    await c.execute(
      "INSERT INTO transactions(id,user_id,party_id,type,amount,date,note) VALUES(?,?,?,'Given',12005,'2026-01-02','Synthetic preservation check')",
      [randomUUID(), owner, party],
    );
    await c.commit();
  }
  const before = await snapshot();
  mkdirSync(".private-backups", { recursive: true });
  const file = ".private-backups/" + database + "-" + Date.now() + ".sql";
  const dump = spawnSync(
    process.env.MYSQLDUMP || "C:/xampp/mysql/bin/mysqldump.exe",
    [
      "--no-defaults",
      "--host=" + host,
      "--port=" + port,
      "--user=" + user,
      "--single-transaction",
      "--hex-blob",
      "--skip-add-drop-table",
      "--result-file=" + file,
      database,
    ],
    {
      env: { ...process.env, MYSQL_PWD: password },
      windowsHide: true,
      encoding: "utf8",
    },
  );
  if (dump.error || dump.status !== 0 || !statSync(file).size)
    throw dump.error || Error(dump.stderr);
  const sql = readFileSync(file, "utf8");
  for (const [name, meta] of Object.entries(before))
    if (
      !sql.includes("CREATE TABLE `" + name + "`") ||
      (meta.count && !sql.includes("INSERT INTO `" + name + "`"))
    )
      throw Error("Backup incomplete");
  console.log("Verified backup", file, statSync(file).size, "bytes", before);
  for (const statement of readFileSync("database/workflow.sql", "utf8")
    .replace(/^--.*$/gm, "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const m = statement.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+)/);
    if (m && (await columns(m[1])).includes(m[2])) continue;
    await c.query(statement);
    if (
      m?.[2] === "recorded_at" &&
      (await columns("transactions")).includes("created_at")
    ) {
      await c.query(
        "UPDATE transactions SET recorded_at=created_at WHERE recorded_at IS NULL",
      );
    }
  }
  if (process.argv.includes("--fixture")) {
    await c.query(
      "UPDATE transactions SET recorded_at=NULL WHERE note='Synthetic preservation check'",
    );
  }
  const after = await snapshot();
  if (digest(before) !== digest(after))
    throw Error("Data changed during migration. Compare snapshot.");
  console.log("Original column digests match. Workflow schema ready.");
} finally {
  await c.end();
}
