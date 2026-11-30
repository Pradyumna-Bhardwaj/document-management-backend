import { Router } from "express";
import { z } from "zod";
import { DatabaseError } from "pg";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import pool from "../config/db";
import { authenticate } from "../middleware/authenticate";

const authRouter = Router();

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET is not configured");
}

const registerUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().min(5).max(100),
  password: z.string().min(8).max(72),
});

const loginUserSchema = z.object({
  email: z.string().trim().email().min(5).max(100),
  password: z.string().min(8).max(72),
});

authRouter.post("/register", async (req, res) => {
  //validate req.body against zod registration schema
  const user = registerUserSchema.safeParse(req.body);
  if (!user.success) {
    res.status(400).json({ status: "error", message: user.error.issues });
    return;
  }

  //extract data from USER.DATA and not req.body which is unvalidated
  const { name, email, password } = user.data;
  const normalizedEmail = email.toLowerCase();

  //async opereations under try catch - password hashing and db query
  try {
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash) 
        VALUES ($1, $2, $3) 
        RETURNING id, name, email, created_at`,
      [name, normalizedEmail, passwordHash],
    );
    res.status(201).json({ status: "success", data: result.rows[0] });
  } catch (err) {
    if (err instanceof DatabaseError && err.code === "23505") {
      res.status(409).json({
        status: "error",
        message: "Email already exists",
      });
      return;
    }
    console.error("Registrations failed:", err);
    res.status(500).json({
      status: "error",
      message: "Registrations failed.",
    });
    return;
  }
});

authRouter.post("/login", async (req, res) => {
  const user = loginUserSchema.safeParse(req.body);
  if (!user.success) {
    res.status(400).json({ status: "error", message: user.error.issues });
    return;
  }

  const { email, password } = user.data;
  const normalizedEmail = email.toLowerCase();

  try {
    const result = await pool.query(
      `SELECT id, name, email, password_hash 
            FROM users 
            WHERE email = $1`,
      [normalizedEmail],
    );
    if (result.rowCount === 0) {
      res
        .status(401)
        .json({ status: "error", message: "Invalid email or password" });
      return;
    }

    const userRecord = result.rows[0];
    const passwordMatch = await bcrypt.compare(
      password,
      userRecord.password_hash,
    );
    if (!passwordMatch) {
      res
        .status(401)
        .json({ status: "error", message: "Invalid email or password" });
      return;
    }

    const token = jwt.sign(
      {
        userId: userRecord.id,
      },
      jwtSecret,
      {
        expiresIn: "1h",
      },
    );
    
    res.status(200).json({
      status: "success",
      data: {
        token: token,
        user: {
          id: userRecord.id,
          name: userRecord.name,
          email: userRecord.email,
        },
      },
    });
  } catch (err) {
    console.error("Login failed:", err);
    res.status(500).json({
      status: "error",
      message: "Login failed.",
    });
    return;
  }
});

authRouter.get("/me", authenticate, async (req, res) => {
    if(!req.user || typeof req.user.id !== "number") {
      return res.status(401).json({ status: "error", message: "Unauthorized" });  
    }

    try{
      const result = await pool.query(
        `SELECT id, name, email, created_at 
        FROM users 
        WHERE id = $1`,
        [req.user.id]
      );

      if(result.rowCount == 0){
        return res.status(404).json({ status: "error", message: "User not found" });
      }

      res.status(200).json({ status: "success", data: result.rows[0] });
    }
    catch(err){
      console.error("Error fetching user data:", err);
      res.status(500).json({ status: "error", message: "Failed to fetch user data" });
    }
});

export default authRouter;
