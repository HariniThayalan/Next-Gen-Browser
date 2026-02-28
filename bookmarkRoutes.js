import express from "express";
import Bookmark from "../models/Bookmark.js";

const router = express.Router();

// 🟢 Add bookmark
router.post("/", async (req, res) => {
  try {
    const { title, content } = req.body;
    const newBookmark = new Bookmark({ title, content });
    await newBookmark.save();
    res.status(201).json(newBookmark);
  } catch (err) {
    res.status(500).json({ message: "Error saving bookmark", error: err });
  }
});

// 🔵 Get all bookmarks
router.get("/", async (req, res) => {
  const all = await Bookmark.find().sort({ createdAt: -1 });
  res.json(all);
});

// 🔴 Clear bookmarks
router.delete("/", async (req, res) => {
  await Bookmark.deleteMany({});
  res.json({ message: "All bookmarks cleared" });
});

export default router;
