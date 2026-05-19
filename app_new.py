import os
import re
import json
import uuid
import threading
import tempfile
import subprocess
from io import BytesIO

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from gtts import gTTS
from groq import Groq
from dotenv import load_dotenv
from youtube_transcript_api import YouTubeTranscriptApi
import whisper


# ======================================================
# APP
# ======================================================
app = Flask(__name__)
CORS(app)


# ======================================================
# ENV
# ======================================================
load_dotenv()

client = Groq(
    api_key=os.getenv("GROQ_API_KEY")
)


# ======================================================
# WHISPER MODEL
# ======================================================
print("Loading Whisper Model...")

whisper_model = whisper.load_model("tiny")

print("Whisper Ready")


# ======================================================
# STORE
# ======================================================
tasks = {}
cache = {}


# ======================================================
# HOME
# ======================================================
@app.route("/")
def home():
    return {
        "status": "running"
    }


@app.route("/ping")
def ping():
    return {
        "status": "ok"
    }


# ======================================================
# GET VIDEO ID (YouTube only)
# ======================================================
def get_video_id(url):

    patterns = [
        r"(?:v=|\/)([\w-]{11})",
        r"(?:youtu\.be\/)([\w-]{11})"
    ]

    for pattern in patterns:

        match = re.search(pattern, url)

        if match:
            return match.group(1)

    return None


# ======================================================
# DETECT PLATFORM
# ======================================================
def detect_platform(url):
    url_lower = url.lower()
    if 'youtube.com' in url_lower or 'youtu.be' in url_lower:
        return 'youtube'
    elif 'instagram.com' in url_lower or 'instagr.am' in url_lower:
        return 'instagram'
    elif 'twitter.com' in url_lower or 'x.com' in url_lower:
        return 'twitter'
    elif 'facebook.com' in url_lower or 'fb.watch' in url_lower:
        return 'facebook'
    elif 'tiktok.com' in url_lower:
        return 'tiktok'
    elif 'vimeo.com' in url_lower:
        return 'vimeo'
    else:
        return 'other'


# ======================================================
# VIDEO META
# ======================================================
def get_video_meta(url):

    platform = detect_platform(url)

    if platform == 'youtube':
        vid = get_video_id(url) or ""
        return {
            "title": "YouTube Video",
            "thumbnail": f"https://img.youtube.com/vi/{vid}/hqdefault.jpg",
            "platform": "youtube"
        }

    # For other platforms, try yt-dlp to get title
    try:
        result = subprocess.run(
            ["python3", "-m", "yt_dlp",
             "--get-title", "--get-thumbnail",
             "--no-download", url],
            capture_output=True, text=True, timeout=30
        )
        lines = result.stdout.strip().split('\n')
        title = lines[0] if len(lines) > 0 else f"{platform.capitalize()} Video"
        thumb = lines[1] if len(lines) > 1 else ""
        return {
            "title": title,
            "thumbnail": thumb,
            "platform": platform
        }
    except Exception as e:
        print(f"Meta error for {platform}:", str(e))
        return {
            "title": f"{platform.capitalize()} Video",
            "thumbnail": "",
            "platform": platform
        }


# ======================================================
# FAST TRANSCRIPT (YouTube only)
# ======================================================
def extract_captions(url):

    try:

        vid = get_video_id(url)

        if not vid:
            return None

        print("Getting Transcript:", vid)

        api = YouTubeTranscriptApi()

        transcript_list = api.list(vid)

        transcripts = list(transcript_list)

        if not transcripts:

            raise Exception("No transcripts available")

        # Find English transcript first
        transcript = None

        for t in transcripts:

            if t.language_code.startswith('en'):

                transcript = t

                break

        if not transcript:

            # Fall back to first available transcript
            transcript = transcripts[0]

        fetched = transcript.fetch()

        text = " ".join(
            [item.text for item in fetched]
        )

        print(f"Transcript Success ({len(text)} chars)")

        return text

    except Exception as e:

        print("Transcript Error:", str(e))

        return None


# ======================================================
# WHISPER / YT-DLP FALLBACK (Works for ALL platforms)
# ======================================================
def extract_audio_whisper(url):

    try:

        print("Using Whisper Fallback for:", url)

        with tempfile.TemporaryDirectory() as tmp:

            output = os.path.join(
                tmp,
                "audio.%(ext)s"
            )

            result = subprocess.run(
                [
                    "python3",
                    "-m",
                    "yt_dlp",
                    "-x",
                    "--audio-format",
                    "mp3",
                    "-o",
                    output,
                    url
                ],
                capture_output=True,
                text=True,
                timeout=120
            )

            print("yt-dlp stdout:", result.stdout[-200:] if result.stdout else "empty")
            print("yt-dlp stderr:", result.stderr[-200:] if result.stderr else "empty")

            mp3 = None

            for file in os.listdir(tmp):

                if file.endswith((".mp3", ".m4a", ".webm", ".opus", ".wav")):

                    mp3 = os.path.join(tmp, file)

            if not mp3:

                print("Audio file not found in:", os.listdir(tmp))

                return None

            print("Transcribing Audio:", mp3)

            result = whisper_model.transcribe(
                mp3
            )

            print(f"Whisper Success ({len(result['text'])} chars)")

            return result["text"]

    except Exception as e:

        print("Whisper Error:", str(e))

        return None


# ======================================================
# CLEAN JSON FROM AI RESPONSE
# ======================================================
def clean_json_response(raw):
    """Extract valid JSON from AI response that may contain markdown fences."""

    # Remove markdown code fences
    cleaned = raw.strip()

    # Remove ```json ... ``` wrapper
    if cleaned.startswith("```"):
        # Find the first newline after opening fence
        first_newline = cleaned.find('\n')
        if first_newline != -1:
            cleaned = cleaned[first_newline + 1:]

        # Remove closing fence
        if cleaned.rstrip().endswith("```"):
            cleaned = cleaned.rstrip()[:-3]

    cleaned = cleaned.strip()

    # Try to find JSON object
    start = cleaned.find('{')
    end = cleaned.rfind('}')

    if start != -1 and end != -1:
        cleaned = cleaned[start:end + 1]

    return cleaned


# ======================================================
# GENERATE NOTES
# ======================================================
def generate_notes(text):

    try:

        print(f"Generating AI Notes ({len(text)} chars of transcript)")

        prompt = f"""
Create comprehensive study notes from this transcript. Return ONLY raw JSON, no markdown.
If transcript is non-English, write notes in English.

JSON format:
{{
  "summary": "3-5 paragraph detailed summary",
  "keypoints": ["point1","point2","point3","point4","point5","point6"],
  "flashcards": [
    {{"q":"Q1?","a":"A1"}},{{"q":"Q2?","a":"A2"}},{{"q":"Q3?","a":"A3"}},{{"q":"Q4?","a":"A4"}},
    {{"q":"Q5?","a":"A5"}},{{"q":"Q6?","a":"A6"}},{{"q":"Q7?","a":"A7"}},{{"q":"Q8?","a":"A8"}}
  ]
}}

Transcript:
{text[:4000]}
"""

        response = client.chat.completions.create(

            model="llama-3.1-8b-instant",

            messages=[
                {
                    "role": "system",
                    "content":
                    "Expert study notes generator. Return ONLY raw JSON. No markdown fences."
                },

                {
                    "role": "user",
                    "content": prompt
                }
            ],

            temperature=0.4,

            max_tokens=2000
        )

        raw = response.choices[0] \
            .message.content.strip()

        print("Raw AI response (first 100):", raw[:100])

        # Clean the response
        cleaned = clean_json_response(raw)

        try:

            data = json.loads(cleaned)

            # Validate structure
            if "summary" not in data:
                data["summary"] = ""
            if "keypoints" not in data:
                data["keypoints"] = []
            if "flashcards" not in data:
                data["flashcards"] = []

            print(f"AI Success: {len(data.get('summary', ''))} char summary, "
                  f"{len(data.get('keypoints', []))} keypoints, "
                  f"{len(data.get('flashcards', []))} flashcards")

            return data

        except json.JSONDecodeError as e:

            print("JSON Parse Error:", str(e))
            print("Cleaned response:", cleaned[:300])

            # Last resort: try to extract what we can
            return {
                "summary": raw[:500],
                "keypoints": [],
                "flashcards": []
            }

    except Exception as e:

        print("AI Error:", type(e).__name__, str(e))

        return {

            "summary":
            "Failed to generate notes",

            "keypoints": [],

            "flashcards": []
        }


# ======================================================
# PROCESS TASK
# ======================================================
def process_task(task_id, url):

    try:

        print("\n========================")
        print("NEW TASK")
        print(task_id)
        print("URL:", url)
        print("Platform:", detect_platform(url))
        print("========================")

        # ==================================================
        # CACHE
        # ==================================================
        if url in cache:

            print("Using Cache")

            tasks[task_id] = cache[url]

            return

        # ==================================================
        # TRANSCRIPT
        # ==================================================
        platform = detect_platform(url)
        text = None

        # For YouTube, try captions first
        if platform == 'youtube':
            text = extract_captions(url)

        # ==================================================
        # WHISPER FALLBACK (works for ALL platforms)
        # ==================================================
        if not text:
            text = extract_audio_whisper(url)

        if not text:

            raise Exception(
                "Could not extract transcript from this video. Make sure the URL is valid."
            )

        # ==================================================
        # META
        # ==================================================
        meta = get_video_meta(url)

        # ==================================================
        # AI
        # ==================================================
        notes = generate_notes(text)

        # ==================================================
        # RESULT
        # ==================================================
        result = {

            "status": "done",

            "title":
            meta["title"],

            "thumbnail":
            meta.get("thumbnail", ""),

            "platform":
            meta.get("platform", "unknown"),

            "summary":
            notes.get("summary", ""),

            "keypoints":
            notes.get("keypoints", []),

            "flashcards":
            notes.get("flashcards", [])
        }

        # ==================================================
        # SAVE
        # ==================================================
        tasks[task_id] = result

        cache[url] = result

        print("TASK COMPLETE ✅")

    except Exception as e:

        print("PROCESS ERROR:", str(e))

        tasks[task_id] = {

            "status": "error",

            "message": str(e)
        }


# ======================================================
# GENERATE
# ======================================================
@app.route("/generate", methods=["POST"])
def generate():

    try:

        data = request.get_json() or {}

        url = data.get("url", "").strip()

        if not url:

            return jsonify({
                "error": "URL required"
            }), 400

        task_id = str(uuid.uuid4())

        tasks[task_id] = {
            "status": "processing"
        }

        thread = threading.Thread(
            target=process_task,
            args=(task_id, url),
            daemon=True
        )

        thread.start()

        return jsonify({
            "task_id": task_id
        }), 202

    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 500


# ======================================================
# RESULT
# ======================================================
@app.route("/result/<task_id>")
def result(task_id):

    return jsonify(

        tasks.get(

            task_id,

            {
                "status": "error",

                "message":
                "Task not found"
            }
        )
    )


# ======================================================
# AUDIO
# ======================================================
@app.route("/audio/<task_id>")
def audio(task_id):

    try:

        task = tasks.get(task_id)

        if not task:

            return jsonify({
                "error":
                "Task not found"
            }), 404

        if task.get("status") != "done":

            return jsonify({
                "error":
                "Result not ready"
            }), 404

        summary = task.get(
            "summary",
            ""
        )

        if not summary:

            return jsonify({
                "error":
                "No summary available"
            }), 404

        tts = gTTS(summary)

        buffer = BytesIO()

        tts.write_to_fp(buffer)

        buffer.seek(0)

        return send_file(
            buffer,
            mimetype="audio/mpeg",
            download_name="summary.mp3"
        )

    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 500


# ======================================================
# RUN
# ======================================================
if __name__ == "__main__":

    app.run(

        debug=True,

        threaded=True,

        host="0.0.0.0",

        port=5001
    )