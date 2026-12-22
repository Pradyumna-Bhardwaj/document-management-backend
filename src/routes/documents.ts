import { Router } from "express";
import { z } from "zod";
import { DatabaseError } from "pg";
import upload from "../config/upload";
import { authenticate } from "../middleware/authenticate";
import pool from "../config/db";
import path from "node:path";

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

docRouter.get("/", authenticate, async (req, res) => {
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
      `SELECT id, title, description, original_filename, mime_type, size_bytes, created_at, updated_at FROM documents WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
      [userId],
    );
    res.status(200).json({ status: "success", data: result.rows });
  } catch (err) {
    console.error("Failed to fetch documents:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch documents." });
  }
});

docRouter.get("/:id", authenticate, async (req, res) => {
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0 || docId > 2147483647) {
    return res.status(400).json({
      status: "error",
      message: "Invalid document ID",
    });
  }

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
      `SELECT id, title, description, original_filename, mime_type, size_bytes, created_at, updated_at FROM documents WHERE id = $1 AND user_id = $2`,
      [docId, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Document not found",
      });
    }

    res.status(200).json({ status: "success", data: result.rows[0] });
  } catch (err) {
    console.error("Failed to fetch document:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch document." });
  }
});

docRouter.get("/download/:id", authenticate, async (req, res, next) => {
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0 || docId > 2147483647) {
    return res.status(400).json({
      status: "error",
      message: "Invalid document ID",
    });
  }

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
      `SELECT id, title, original_filename, file_path FROM documents WHERE id = $1 AND user_id = $2`,
      [docId, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Document not found",
      });
    }

    const absoluteFilePath = path.resolve(result.rows[0].file_path);
    res.download(absoluteFilePath, result.rows[0].original_filename, (err)=>{
      if(!err) return;
      console.error("Failed to download document:", err);

      if(res.headersSent) {
        return next(err);
      }

      const missing = (err as NodeJS.ErrnoException).code === "ENOENT";

      res.status(missing ? 404 : 500).json({
        status: "error",
        message: missing ? "Document file not found" : "Failed to download document",
      });
    });
  } catch (err) {
    console.error("Failed to fetch document:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch document." });
  }
});

export default docRouter;
