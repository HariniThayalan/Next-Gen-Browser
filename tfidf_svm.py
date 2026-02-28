import requests
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from transformers import pipeline
from cachetools import TTLCache
import logging
from typing import List
from bs4 import BeautifulSoup
import re
import os
from youtube_transcript_api import YouTubeTranscriptApi
import urllib.parse

# ---------------- ENV SETTINGS ----------------
os.environ["HF_HUB_DOWNLOAD_TIMEOUT"] = "120"
os.environ["HF_HUB_DOWNLOAD_RETRIES"] = "5"

try:
    from serpapi import GoogleSearch
except ImportError:
    GoogleSearch = None

# ---------------- LOGGING ----------------
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

# ---------------- CACHE + SUMMARIZER ----------------
cache = TTLCache(maxsize=100, ttl=3600)
summarizer = pipeline(
    "summarization",
    model="sshleifer/distilbart-cnn-12-6",
    device=-1
)

# ---------------- SERPAPI KEY ----------------
SERPAPI_KEY = "15ac5cc939ac0a8b918f79020707c7452950aec2d72eefd2948c8a5e3ea58108"

# ---------------- SEARCH ----------------
def extract_youtube_text(url):
    try:
        query = urllib.parse.urlparse(url)
        video_id = urllib.parse.parse_qs(query.query).get("v")
        if not video_id:
            return ""

        transcript = YouTubeTranscriptApi.get_transcript(video_id[0])
        text = " ".join([t["text"] for t in transcript[:300]])
        return text
    except Exception:
        return ""
def extract_instagram_metadata(url):
    try:
        headers = {"User-Agent": "Mozilla/5.0"}
        r = requests.get(url, headers=headers, timeout=10)
        soup = BeautifulSoup(r.text, "html.parser")

        desc = soup.find("meta", property="og:description")
        title = soup.find("title")

        content = ""
        if title:
            content += title.get_text() + " "
        if desc:
            content += desc["content"]

        return content.strip()
    except Exception:
        return ""
def search_serpapi(query: str, num_results: int = 6) -> List[str]:
    params = {
        "api_key": SERPAPI_KEY,
        "engine": "google",
        "q": query,
        "google_domain": "google.com",
        "hl": "en",
        "num": num_results
    }

    try:
        if GoogleSearch:
            search = GoogleSearch(params)
            results = search.get_dict()
        else:
            resp = requests.get("https://serpapi.com/search", params=params)
            results = resp.json()

        urls = [
            r["link"]
            for r in results.get("organic_results", [])
            if "link" in r
        ]

        logging.info(f"Fetched {len(urls)} URLs for '{query}'")
        return urls

    except Exception as e:
        logging.error(f"SerpAPI error: {e}")
        return []

# ---------------- SCRAPER ----------------
def scrape_webpage(url: str) -> str:
    if url in cache:
        return cache[url]

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    }

    try:
        response = requests.get(url, headers=headers, timeout=10)
        soup = BeautifulSoup(response.text, "html.parser")

        for tag in soup(["script", "style", "nav", "footer"]):
            tag.decompose()

        texts = [
            t.get_text(strip=True)
            for t in soup.find_all(["p", "h1", "h2", "h3", "article"])
            if len(t.get_text(strip=True)) > 30
        ]

        text = " ".join(texts[:10])
        text = re.sub(r"\s+", " ", text).strip()

        if len(text) > 100:
            cache[url] = text
            return text

    except Exception as e:
        logging.error(f"Scrape failed for {url}: {e}")

    return ""

# ---------------- SAFE SUMMARIZATION ----------------
def summarize_text_safe(text: str) -> str:
    words = text.split()
    if len(words) < 40:
        return text[:300]

    max_len = min(120, int(len(words) * 0.7))
    min_len = min(40, max_len - 10)

    try:
        return summarizer(
            text[:2000],
            max_length=max_len,
            min_length=min_len,
            do_sample=False
        )[0]["summary_text"]
    except Exception:
        return text[:300]

# ---------------- MAIN PIPELINE ----------------
def main(query: str = None):
    
    if not query:
        query = input("Enter query: ").strip()
    query = re.sub(r"[^\w\s\+\#\.]", "", query.lower())
    query = " ".join(query.split()[:6])
    # 1. Search
    urls = search_serpapi(query)

    if not urls:
        print("No URLs fetched.")
        return

    # 2. Scrape
    docs = []

    for url in urls:
        if "youtube.com/watch" in url:
            yt_text = extract_youtube_text(url)
            if yt_text:
                docs.append(yt_text)

        elif "instagram.com" in url:
            ig_text = extract_instagram_metadata(url)
            if ig_text:
                # remove platform boilerplate and numeric noise
                ig_text = re.sub(r"\b\d+(?:,\d+)*\b", "", ig_text)
                ig_text = re.sub(r"followers?|posts?|following", "", ig_text, flags=re.I)
                ig_text = re.sub(r"see instagram photos and videos from", "", ig_text, flags=re.I)
                ig_text = re.sub(r"\s+", " ", ig_text).strip()

                if ig_text:
                    docs.append(ig_text)

        else:
            text = scrape_webpage(url)
            if text:
                docs.append(text)

    if not docs:
        print("No usable documents found.")
        return

    # 3. TF-IDF KEYWORD RANKING (NO SVM)
    vectorizer = TfidfVectorizer(
        stop_words="english",
        token_pattern=r"(?u)\b\w[\w\+\#\.]+\b",
        max_features=3000
    )

    X = vectorizer.fit_transform(docs)
    query_vec = vectorizer.transform([query])

    scores = (X @ query_vec.T).toarray().ravel()
    ranked_idx = scores.argsort()[::-1]
    ranked_docs = [docs[i] for i in ranked_idx]

    # 4. OUTPUT
    print("\n--- TOP DOCUMENT SUMMARIES ---")

    shown = 0
    for doc in ranked_docs:
        if shown == 3:
            break

        cleaned_doc = re.sub(
            r"\b(followers?|posts?|following|instagram|youtube|subscribe)\b",
            "",
            doc,
            flags=re.I
        )
        cleaned_doc = re.sub(r"\s+", " ", cleaned_doc).strip()

        # skip weak / non-theory content
        if len(cleaned_doc.split()) < 40:
            continue

        print(f"\n--- Document {shown + 1} ---")
        print(summarize_text_safe(cleaned_doc))
        shown += 1

# ---------------- LOCAL TEST ----------------
if __name__ == "__main__":
    main()