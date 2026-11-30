import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}
const jwtSecret = getJwtSecret();

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({
        status: "error",
        message: "Authorization header missing or invalid",
      });
  }

  const token = authHeader.slice(7).trim(); // Remove "Bearer " prefix
  if (!token) {
    return res
      .status(401)
      .json({ status: "error", message: "Authorization token missing" });
  }
  
  try {
    const decoded = jwt.verify(token, jwtSecret);
    
    if(typeof decoded === "string" || typeof decoded.userId !== "number") {
      return res
        .status(401)
        .json({
          status: "error",
          message: "Invalid or expired token",
        });
    }

    req.user = { id: decoded.userId };

    next();
  } catch (err) {
    return res
      .status(401)
      .json({ status: "error", message: "Invalid or expired token" });
  }
}
