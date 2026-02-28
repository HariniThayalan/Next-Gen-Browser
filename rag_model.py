"""
Web-wide RAG model using web search, scraping, and retrieval.
Dependencies:
    pip install requests beautifulsoup4 langchain faiss-cpu sentence-transformers transformers torch serpapi
"""

import requests
from bs4 import BeautifulSoup
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.embeddings import OpenAIEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_community.document_loaders import TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document
from langchain.chains import RetrievalQA
from langchain.prompts import PromptTemplate

from langchain_community.llms import HuggingFacePipeline
from transformers import pipeline
import torch
from serpapi import GoogleSearch
from youtube_transcript_api import YouTubeTranscriptApi
import urllib.parse
import re

# ---------------------- CONFIG ----------------------
SERPAPI_KEY = "15ac5cc939ac0a8b918f79020707c7452950aec2d72eefd2948c8a5e3ea58108"
NUM_RESULTS = 5
TOP_K_DOCS = 3  # Number of top documents to print

# ---------------------- Web Search ----------------------
def search_web(query: str):
    """Search Google using SerpAPI and return top URLs"""
    params = {
        "engine": "google",
        "q": query,
        "api_key": SERPAPI_KEY,
        "num": NUM_RESULTS
    }
    search = GoogleSearch(params)
    results = search.get_dict()
    urls = [r['link'] for r in results.get("organic_results", []) if 'link' in r]
    print(f"\n🔍 Found URLs: {urls}")
    return urls

# ---------------------- Web Scraper ----------------------
def scrape_website(url: str) -> str:
    try:
        response = requests.get(url, timeout=15)
        soup = BeautifulSoup(response.text, "html.parser")
        paragraphs = [p.get_text() for p in soup.find_all("p") if len(p.get_text()) > 20]
        content = "\n".join(paragraphs)
        print(f"✅ Scraped {len(content.split())} words from {url}")
        return content
    except Exception as e:
        print(f"⚠ Failed to scrape {url}: {e}")
        return ""
def extract_youtube_text(url):
    try:
        parsed = urllib.parse.urlparse(url)
        video_id = urllib.parse.parse_qs(parsed.query).get("v")
        if not video_id:
            return ""

        transcript = YouTubeTranscriptApi.get_transcript(video_id[0])
        return " ".join([t["text"] for t in transcript[:300]])
    except Exception:
        return ""

def extract_instagram_metadata(url):
    try:
        headers = {"User-Agent": "Mozilla/5.0"}
        r = requests.get(url, headers=headers, timeout=10)
        soup = BeautifulSoup(r.text, "html.parser")

        title = soup.find("title")
        desc = soup.find("meta", property="og:description")

        content = ""
        if title:
            content += title.get_text() + " "
        if desc:
            content += desc["content"]

        return content.strip()
    except Exception:
        return ""
def extract_youtube_channel_metadata(url):
    try:
        r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=10)
        soup = BeautifulSoup(r.text, "html.parser")
        title = soup.find("title")
        desc = soup.find("meta", {"name": "description"})

        content = ""
        if title:
            content += title.get_text() + " "
        if desc:
            content += desc.get("content", "")

        return content.strip()
    except Exception:
        return ""
# ---------------------- Retriever ----------------------
def build_retriever(text: str):
    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = splitter.split_text(text)
    documents = [Document(page_content=chunk) for chunk in chunks]
    embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
    db = FAISS.from_documents(documents, embeddings)
    return db

# ---------------------- Answer Generator ----------------------

def generate_answer(db, query: str) -> str:
    retriever = db.as_retriever(search_type="similarity", search_kwargs={"k": 3})

    # Show top K documents first
    top_docs = retriever.get_relevant_documents(query)
    print("\n--- TOP DOCUMENTS ---")
    for i, doc in enumerate(top_docs[:TOP_K_DOCS]):
        print(f"\nDocument {i+1}:\n", " ".join(doc.page_content.split()[:100]), "...\n")

    # Generate answer
    hf_pipeline = pipeline(
    "text2text-generation",
    model="google/flan-t5-base",
    device=0 if torch.cuda.is_available() else -1
    )

    local_llm = HuggingFacePipeline(pipeline=hf_pipeline)

    prompt = PromptTemplate(
        input_variables=["context", "question"],
        template="""
    You are an expert explainer.

    Using the context below, write a clear, theory-style explanation
    of the topic mentioned in the question.

    Do NOT list URLs.
    Do NOT mention follower counts or profile statistics.
    Do NOT repeat social-media boilerplate.

    Explain in simple academic language, as if answering an exam question.

    Context:
    {context}

    Question:
    {question}

    Answer:
    """
    )

    qa_chain = RetrievalQA.from_chain_type(
        llm=local_llm,
        chain_type="stuff",
        retriever=retriever,
        chain_type_kwargs={"prompt": prompt},
    )

    return qa_chain.run(query)

def main(query: str):
    """Main function for Flask to call"""
    query = re.sub(r"[^\w\s\+\#\.]", "", query.lower())
    query = " ".join(query.split()[:10])
    print(f"\n🚀 RAG pipeline started for query: {query}")

    # Step 1: Search the web
    urls = search_web(query)
    if not urls:
        return "No results found from web search."

    # Step 2: Scrape all results
    combined_text = ""

    for url in urls:
        if "youtube.com/watch" in url:
            yt_text = extract_youtube_text(url)
            if yt_text:
                combined_text += yt_text + "\n"

        elif "youtube.com" in url:
            yt_meta = extract_youtube_channel_metadata(url)
            if yt_meta:
                combined_text += yt_meta + "\n"

        elif "instagram.com" in url:
            ig_text = extract_instagram_metadata(url)
            if ig_text:
                cleaned = ig_text.lower()
                cleaned = re.sub(r"\b\d+(?:,\d+)*\b", "", cleaned)
                cleaned = re.sub(r"followers?|posts?|following|see instagram photos and videos from", "", cleaned, flags=re.I)
                cleaned = re.sub(r"\s+", " ", cleaned).strip()

                if len(cleaned.split()) > 8:
                    combined_text += cleaned + "\n"

        else:
            text = scrape_website(url)
            if text:
                combined_text += text + "\n"

    if not combined_text.strip():
        combined_text = "Limited textual context was available from social media sources."

    # Step 3: Build retriever (FAISS DB)
    db = build_retriever(combined_text)

    # Step 4: Generate RAG answer
    answer = generate_answer(db, query)
    print("\n🧾 Final RAG Answer:\n", answer)
    return answer
# ---------------------- Local Testing ----------------------#
if __name__ == "__main__":
    user_query = input("Enter your question: ").strip()
    output = main(user_query)
    print("\n✅ Done! Answer:\n", output)

