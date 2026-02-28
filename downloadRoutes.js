import express from "express";
import Download from "../models/Download.js";

const router = express.Router();

// 🟢 Add download
router.post("/", async (req, res) => {
  try {
    const { filename, time } = req.body;
    const newDownload = new Download({ filename, time });
    await newDownload.save();
    res.status(201).json(newDownload);
  } catch (err) {
    res.status(500).json({ message: "Error saving download", error: err });
  }
});

// 🔵 Get all downloads
router.get("/", async (req, res) => {
  const all = await Download.find().sort({ createdAt: -1 });
  res.json(all);
});

// 🔴 Clear downloads
router.delete("/", async (req, res) => {
  await Download.deleteMany({});
  res.json({ message: "All downloads cleared" });
});

export default router;
