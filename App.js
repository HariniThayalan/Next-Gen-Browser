import React, { useState, useEffect } from "react";
import "./App.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

function App() {
  const [tabs, setTabs] = useState([
    { id: 1, title: "New Tab", query: "", svmOutput: "", ragOutput: "", loading: false },
  ]);
  const [activeTab, setActiveTab] = useState(1);
  const [history, setHistory] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [downloads, setDownloads] = useState([]);

  // 🔁 Load history from backend (MongoDB)
  useEffect(() => {
    // Fetch search history
    fetch("http://localhost:4000/api/search")
      .then((res) => res.json())
      .then((data) => setHistory(data))
      .catch((err) => console.error("Error loading history:", err));

    // Fetch bookmarks
    fetch("http://localhost:4000/api/bookmarks")
      .then((res) => res.json())
      .then((data) => setBookmarks(data))
      .catch((err) => console.error("Error loading bookmarks:", err));

    // Fetch downloads
    fetch("http://localhost:4000/api/downloads")
      .then((res) => res.json())
      .then((data) => setDownloads(data))
      .catch((err) => console.error("Error loading downloads:", err));
  }, []);

  const currentTab = tabs.find((t) => t.id === activeTab);

  // 🔍 Search query
  const handleSearch = async (tabId) => {
    setTabs((prevTabs) =>
      prevTabs.map((tab) =>
        tab.id === tabId ? { ...tab, loading: true } : tab
      )
    );

    const tab = tabs.find((t) => t.id === tabId);
    if (!tab.query.trim()) {
      alert("Please enter a query!");
      setTabs((prevTabs) =>
        prevTabs.map((t) =>
          t.id === tabId ? { ...t, loading: false } : t
        )
      );
      return;
    }

    try {
      const response = await fetch("http://localhost:5001/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: tab.query }),
      });

      if (!response.ok) throw new Error("Failed to fetch response from backend");

      const data = await response.json();

      setTabs((prevTabs) =>
        prevTabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                svmOutput: data.svm_output || "No SVM output",
                ragOutput: data.rag_output || "No RAG output",
                loading: false,
              }
            : t
        )
      );

      // ✅ Update local history (moved *inside* here)
      const newHistoryItem = {
        query: tab.query,
        ragOutput: data.rag_output || "No AI result.",
        svmOutput: data.svm_output || "No Keyword Model result.",
        time: new Date().toLocaleString(),
      };

      // ✅ Update local history
      setHistory((prev) => [newHistoryItem, ...prev]);

      // ✅ Save history to MongoDB
      await fetch("http://localhost:4000/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: newHistoryItem.query,
          ragOutput: newHistoryItem.ragOutput,
          svmOutput: newHistoryItem.svmOutput,
        }),
      });
      toast.success("Search completed! 🤖", { autoClose: 2000 });

    } catch (error) {
      console.error("❌ Error during search:", error);
      alert("Search failed. Check console for details.");

      setTabs((prevTabs) =>
        prevTabs.map((t) =>
          t.id === tabId ? { ...t, loading: false } : t
        )
      );
    }
  };
  const extractDocuments = (text) => {
    if (!text) return { docs: [], finalAnswer: "" };

    // Remove pipeline noise
    let cleaned = text
      .replace(/🚀.*?\n/gi, "")
      .replace(/🔍.*?\n/gi, "")
      .replace(/✅.*?\n/gi, "")
      .replace(/--- TOP DOCUMENTS ---/gi, "")
      .replace(/https?:\/\/\S+/gi, "")
      .trim();

    // Extract Final RAG Answer (if present)
    let finalAnswer = "";
    const finalMatch = cleaned.match(/Final RAG Answer:(.*)/is);
    if (finalMatch) {
      finalAnswer = finalMatch[1].trim();
      cleaned = cleaned.replace(finalMatch[0], "");
    }

    // Extract documents
    const docMatches = cleaned.split(/Document\s+\d+/i).filter(d => d.trim());

    return {
      docs: docMatches.map(d => d.trim()),
      finalAnswer
    };
  };
  // 💾 Download result as Word file
  const handleDownload = async () => {
    if (!currentTab.svmOutput && !currentTab.ragOutput) return;

    const svm = extractDocuments(currentTab.svmOutput);
    const rag = extractDocuments(currentTab.ragOutput);

    const renderDocs = (docs) =>
      docs.map(
        (d, i) => `
          <p><b>Document ${i + 1}</b></p>
          <p>${d}</p>
        `
      ).join("<br/>");

    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office'
            xmlns:w='urn:schemas-microsoft-com:office:word'
            xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>AI Result</title></head>
      <body>

        <h2>Query</h2>
        <p>${currentTab.query}</p>
        <hr/>

        <h2>🧮 SVM (TF-IDF) Results</h2>
        ${renderDocs(svm.docs)}

        <hr/>

        <h2>🧠 RAG Results</h2>
        ${renderDocs(rag.docs)}

        ${
          rag.finalAnswer
            ? `<hr/><h2>Final RAG Answer</h2><p>${rag.finalAnswer}</p>`
            : ""
        }

      </body>
      </html>
    `;

    const blob = new Blob(["\ufeff", content], { type: "application/msword" });

    const safeQuery = currentTab.query.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
    const filename = `${safeQuery || "Result"}.doc`;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();

    toast.success(`⬇️ "${filename}" downloaded successfully!`);
  };


  // ⭐ Bookmark result
  const handleBookmark = async () => {
  const newBookmark = {
    title: currentTab.query,
    content: currentTab.ragOutput || currentTab.svmOutput,
  };

  // Save in MongoDB
  await fetch("http://localhost:4000/api/bookmarks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(newBookmark),
  });

  // Update local state
  setBookmarks((prev) => [newBookmark, ...prev]);
  toast.success("⭐ Bookmark added successfully!");
};

  // ➕ Add new tab
  const addNewTab = () => {
    const newId = Date.now();
    setTabs([
      ...tabs,
      { id: newId, title: "New Tab", query: "", svmOutput: "", ragOutput: "", loading: false },
    ]);
    setActiveTab(newId);
  };

  // ❌ Close tab
  const closeTab = (id) => {
    if (tabs.length === 1) return; // prevent closing last tab
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (id === activeTab && remaining.length > 0) {
      setActiveTab(remaining[remaining.length - 1].id);
    }
  };

  return (
    <div className="app-container">
      <ToastContainer 
        position="top-right" 
        autoClose={3000} 
        hideProgressBar={false} 
        newestOnTop={true} 
        closeOnClick 
        pauseOnHover 
        draggable 
      />
      <header>
        <h1 className="app-title">NEXT GEN BROWSER</h1>

        <div className="header-tabs">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              🔥 {tab.title}
              {tabs.length > 1 && (
                <span
                  className="close-tab"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                >
                  ❌
                </span>
              )}
            </div>
          ))}

          <button className="add-tab-btn" onClick={addNewTab}>
            ➕
          </button>

          <div className="tab" onClick={() => setActiveTab("Bookmarks")}>
            ⭐ Bookmarks
          </div>

          <div className="tab" onClick={() => setActiveTab("History")}>
            🕓 History
          </div>

          <div className="tab" onClick={() => setActiveTab("Downloads")}>
            📥 Downloads
          </div>
        </div>

        {typeof activeTab === "number" && (
          <div className="search-bar">
            <input
              type="text"
              placeholder="Search with AI or enter a query..."
              value={currentTab.query}
              onChange={(e) =>
                setTabs((prevTabs) =>
                  prevTabs.map((t) =>
                    t.id === activeTab ? { ...t, query: e.target.value } : t
                  )
                )
              }
            />
            <button
              onClick={() => handleSearch(activeTab)}
              disabled={currentTab.loading}
              className={`px-4 py-2 rounded-md ${
                currentTab.loading ? "bg-gray-400" : "bg-blue-500 hover:bg-blue-600"
              } text-white`}
            >
              {currentTab.loading ? "Searching..." : "Search"}
            </button>
          </div>
        )}
      </header>
      {/* 🔄 Loading Animation */}
      {typeof activeTab === "number" && currentTab.loading && (
        <>
          <div className="ai-loader">
            <div className="ai-spinner"></div>
            <p className="ai-loader-text">🧠 Analyzing content…</p>
          </div>

          <div className="results-horizontal">
            <div className="skeleton-card"></div>
            <div className="skeleton-card"></div>
          </div>
        </>
      )}

      {/* Tab Content */}
      {typeof activeTab === "number" && !currentTab.loading && (
        <>
          <div className="results-horizontal">
            <div className="card">
              <h2>🧮 Keyword-Based Result</h2>
              <pre>{currentTab.svmOutput}</pre>
            </div>
            <div className="card">
              <h2>🤖 AI-Generated Answer</h2>
              <pre>{currentTab.ragOutput}</pre>
            </div>
          </div>

          {(currentTab.svmOutput || currentTab.ragOutput) && (
            <div style={{ textAlign: "center", margin: "20px 0" }}>
              <button onClick={handleDownload} className="modern-btn">
                ⬇️ Download Result
              </button>
              <button onClick={handleBookmark} className="modern-btn">
                ⭐ Add to Bookmarks
              </button>
            </div>
          )}
        </>
      )}
      {/* Bookmarks Tab */}
      {activeTab === "Bookmarks" && (
        <div className="card">
          <h2>⭐ Bookmarks</h2>
          {bookmarks.length === 0 ? (
            <p>No bookmarks yet.</p>
          ) : (
            <>
              <button
                className="modern-btn"
                onClick={async () => {
                  await fetch("http://localhost:4000/api/bookmarks", {
                    method: "DELETE",
                  });
                  setBookmarks([]);
                  toast.info("🗑️ Bookmarks cleared");
                }}
              >
                🗑️ Clear Bookmarks
              </button>

              {bookmarks.map((b, i) => (
                <div
                  key={i}
                  style={{
                    position: "relative",
                    background: "#222",
                    padding: "10px",
                    margin: "10px 0",
                    borderRadius: "10px",
                  }}
                >
                  <h4>{b.title}</h4>
                  <span
                    style={{
                      position: "absolute",
                      right: "15px",
                      top: "10px",
                      cursor: "pointer",
                      color: "red",
                    }}
                    onClick={async () => {
                      await fetch(`http://localhost:4000/api/bookmarks/${b._id}`, {
                        method: "DELETE",
                      });
                      setBookmarks((prev) => prev.filter((bm) => bm._id !== b._id));
                      toast.info(`Bookmark "${b.title}" deleted`);
                    }}

                  >
                    ❌
                  </span>
                  <hr />
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* History Tab */}
      {activeTab === "History" && (
        <div className="card">
          <h2>🕓 Search History</h2>
          {history.length === 0 ? (
            <p>No searches yet.</p>
          ) : (
            <>
              <button
                className="modern-btn"
                onClick={async () => {
                  await fetch("http://localhost:4000/api/search", {
                    method: "DELETE",
                  });
                  setHistory([]);
                  toast.info("🗑️ History cleared");
                }}
              >
                🗑️ Clear History
              </button>

              {history.map((h, i) => (
                <div
                  key={i}
                  className="history-item"
                  onClick={() => {
                    const newTab = {
                      id: Date.now(),
                      title: "Previous Search",
                      query: h.query,
                      svmOutput: h.svmOutput,
                      ragOutput: h.ragOutput,
                    };
                    setTabs([...tabs, newTab]);
                    setActiveTab(newTab.id);
                  }}
                  style={{
                    cursor: "pointer",
                    background: "#222",
                    padding: "10px",
                    margin: "10px 0",
                    borderRadius: "10px",
                  }}
                >
                  <h4>{h.query}</h4>
                  <small>{new Date(h.time).toLocaleString()}</small>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Downloads Tab */}
      {activeTab === "Downloads" && (
        <div className="card">
          <h2>📥 Downloads</h2>
          {downloads.length === 0 ? (
            <p>No files downloaded yet.</p>
          ) : (
            <>
              <button
                className="modern-btn"
                onClick={async () => {
                  await fetch("http://localhost:4000/api/downloads", {
                    method: "DELETE",
                  });
                  setDownloads([]);
                  toast.info("🗑️ Downloads cleared");
                }}
              >
                🗑️ Clear Downloads
              </button>

              {downloads.map((d, i) => (
                <div
                  key={i}
                  style={{
                    position: "relative",
                    background: "#222",
                    padding: "10px",
                    margin: "10px 0",
                    borderRadius: "10px",
                  }}
                >
                  <p>{d.filename}</p>
                  <small>{d.time}</small>
                  <span
                    style={{
                      position: "absolute",
                      right: "15px",
                      top: "10px",
                      cursor: "pointer",
                      color: "red",
                    }}
                    onClick={async () => {
                      await fetch(`http://localhost:4000/api/downloads/${d._id}`, {
                        method: "DELETE",
                      });
                      setDownloads((prev) => prev.filter((dl) => dl._id !== d._id));
                      toast.info(`File "${d.filename}" deleted`);
                    }}
                  >
                    ❌
                  </span>
                  <hr />
                </div>
              ))}
            </>
          )}
        </div>
      )}

      <footer>
        <p>© 2025 Next Gen Browser | Built with Flask + React</p>
      </footer>
    </div>
  );
}
export default App;


