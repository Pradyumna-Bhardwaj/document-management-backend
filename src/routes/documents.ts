import { Router } from "express";
import { z } from "zod";
import { DatabaseError } from "pg";
import upload from "../config/upload";
import { authenticate } from "../middleware/authenticate";
import pool from "../config/db";

const docRouter = Router();

const docUploadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title is required.")
    .max(255, "Title cannot exceed 255 characters."),
  description: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().trim().max(2000).optional(),
  ),
});

docRouter.post(
  "/upload",
  authenticate,
  upload.single("file"),
  async (req, res) => {
    const docData = docUploadSchema.safeParse(req.body);
    if (!docData.success) {
      res.status(400).json({ status: "error", message: docData.error.issues });
      return;
    }

    if (!req.file) {
      res
        .status(400)
        .json({ status: "error", message: "Document file is required." });
      return;
    }

    const { title, description } = docData.data;
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        status: "error",
        message: "Authentication required",
      });
      return;
    }

    try {
      const result = await pool.query(
        `INSERT INTO documents (
    user_id,
    title,
    description,
    original_filename,
    stored_filename,
    file_path,
    mime_type,
    size_bytes
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  RETURNING
    id,
    user_id,
    title,
    description,
    original_filename,
    stored_filename,
    mime_type,
    size_bytes,
    created_at`,
        [
          userId,
          title,
          description ?? null,
          req.file.originalname,
          req.file.filename,
          req.file.path,
          req.file.mimetype,
          req.file.size,
        ],
      );
      res.status(201).json({ status: "success", data: result.rows[0] });
    } catch (err) {
      console.error("Document upload failed:", err);
      res
        .status(500)
        .json({ status: "error", message: "Document upload failed." });
    }
  },
);

export default docRouter;
