import axios from "axios";

export const handleQuery = async (req, res) => {
  const { query } = req.body;

  try {
    const response = await axios.post("http://127.0.0.1:5000/query", { query });
    res.json(response.data);
  } catch (error) {
    console.error("Flask backend error:", error.message);
    res.status(500).json({ error: "Failed to get response from ML model" });
  }
};
