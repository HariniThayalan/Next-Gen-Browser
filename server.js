import express from "express";
import mongoose from "mongoose";
import cors from "cors";

const app = express();
app.use(express.json());
app.use(cors());

// ✅ Connect MongoDB
mongoose
  .connect("mongodb://127.0.0.1:27017/ragbrowser", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ MongoDB Connection Error:", err));

// ✅ Schemas
const searchSchema = new mongoose.Schema({
  query: String,
  ragOutput: String,
  svmOutput: String,
  time: { type: Date, default: Date.now },
});

const bookmarkSchema = new mongoose.Schema({
  title: String,
  content: String,
  time: { type: Date, default: Date.now },
});

const downloadSchema = new mongoose.Schema({
  filename: String,
  time: { type: Date, default: Date.now },
});

const Search = mongoose.model("Search", searchSchema);
const Bookmark = mongoose.model("Bookmark", bookmarkSchema);
const Download = mongoose.model("Download", downloadSchema);

// ✅ SEARCH ROUTES
app.get("/api/search", async (req, res) => {
  const history = await Search.find().sort({ time: -1 });
  res.json(history);
});

app.post("/api/search", async (req, res) => {
  const { query, ragOutput, svmOutput } = req.body;
  await new Search({ query, ragOutput, svmOutput }).save();
  res.json({ success: true });
});

app.delete("/api/search", async (req, res) => {
  await Search.deleteMany({});
  res.json({ success: true });
});

// ✅ BOOKMARK ROUTES
app.get("/api/bookmarks", async (req, res) => {
  const bookmarks = await Bookmark.find().sort({ time: -1 });
  res.json(bookmarks);
});

app.post("/api/bookmarks", async (req, res) => {
  const { title, content } = req.body;
  await new Bookmark({ title, content }).save();
  res.json({ success: true });
});

app.delete("/api/bookmarks", async (req, res) => {
  await Bookmark.deleteMany({});
  res.json({ success: true });
});

// ✅ DOWNLOAD ROUTES
app.get("/api/downloads", async (req, res) => {
  const downloads = await Download.find().sort({ time: -1 });
  res.json(downloads);
});

app.post("/api/downloads", async (req, res) => {
  const { filename } = req.body;
  await new Download({ filename }).save();
  res.json({ success: true });
});

app.delete("/api/downloads", async (req, res) => {
  await Download.deleteMany({});
  res.json({ success: true });
});

// Delete all bookmarks
app.delete("/api/bookmarks", async (req, res) => {
  await Bookmark.deleteMany({});
  res.json({ message: "All bookmarks cleared" });
});

// Delete one bookmark
app.delete("/api/bookmarks/:id", async (req, res) => {
  try {
    await Bookmark.findByIdAndDelete(req.params.id);
    res.json({ message: "Bookmark deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error deleting bookmark" });
  }
});


// Delete all downloads
app.delete("/api/downloads", async (req, res) => {
  await Download.deleteMany({});
  res.json({ message: "All downloads cleared" });
});

// Delete one download
app.delete("/api/downloads/:id", async (req, res) => {
  try {
    await Download.findByIdAndDelete(req.params.id);
    res.json({ message: "Download deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error deleting download" });
  }
});


app.listen(4000, () => console.log("🚀 Server running on port 4000"));
