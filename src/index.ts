import "dotenv/config";
import express = require("express");

import pool from "./config/db";
import authRouter from "./routes/auth";
import docRouter from "./routes/documents";

const app = express();
const port = 3000;

app.use(express.json());
app.use("/auth", authRouter);
app.use("/documents", docRouter);


app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/health/db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS database_time");
    res
      .status(200)
      .json({ status: "ok", database_time: result.rows[0].database_time });
  } catch (err) {
    console.error("Database health check failed:", err);
    res
      .status(500)
      .json({ status: "error", message: "Database health check failed" });
    return;
  }
});

app.listen(port, () => {
  console.log("server listening on port:", port);
});
