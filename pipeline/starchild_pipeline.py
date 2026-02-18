#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════════════════╗
║            ★  STARCHILD — Video Pipeline MVP  ★                ║
║                                                                  ║
║  Automated 15-second social video generation for fan remixes.    ║
║  Generates lip-synced, watermarked 9:16 vertical video.         ║
╚══════════════════════════════════════════════════════════════════╝

Pipeline Steps:
  1. Prompt Construction (base prompt + fan modifier / dice roll)
  2. Image-to-Video Generation (Kling AI 3.0 via fal.ai)
  3. Lip-Sync (SyncLabs Lipsync-2-Pro)
  4. FFmpeg Post-Processing (crop, watermark, mux, export)

Usage:
  python starchild_pipeline.py \\
    --artist-image assets/test_artist_image.png \\
    --base-prompt "A character walking down the Las Vegas Strip" \\
    --fan-modifier "in a cyberpunk anime style" \\
    --audio-hook assets/test_audio_hook.wav \\
    --mock

  # With dice roll (random LLM-generated modifier):
  python starchild_pipeline.py \\
    --artist-image assets/test_artist_image.png \\
    --base-prompt "A character walking down the Las Vegas Strip" \\
    --dice-roll \\
    --audio-hook assets/test_audio_hook.wav \\
    --mock

Author: Starchild Engineering
"""

import argparse
import json
import logging
import os
import random
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

import requests

# ---------------------------------------------------------------------------
#  Configuration
# ---------------------------------------------------------------------------

SCRIPT_DIR = Path(__file__).parent.resolve()
OUTPUT_DIR = SCRIPT_DIR / "output"
ASSETS_DIR = SCRIPT_DIR / "assets"
WATERMARK_PATH = ASSETS_DIR / "starchild_watermark.png"
DUMMY_VIDEO_PATH = ASSETS_DIR / "dummy_generated_video.mp4"

# Target output spec
TARGET_WIDTH = 1080
TARGET_HEIGHT = 1920
TARGET_DURATION = 15  # seconds
TARGET_FPS = 24
WATERMARK_OPACITY = 0.80
WATERMARK_MARGIN = 30  # px from bottom-right

# API endpoints (easily swappable)
KLING_API_ENDPOINT = "https://fal.run/fal-ai/kling-video/v2/image-to-video"
SYNCLABS_API_ENDPOINT = "https://api.sync.so/v2/generate"

# ---------------------------------------------------------------------------
#  Logging setup
# ---------------------------------------------------------------------------


def setup_logging(verbose: bool = False) -> logging.Logger:
    """Configure pipeline logger with timestamps and step labels."""
    logger = logging.getLogger("starchild")
    logger.setLevel(logging.DEBUG if verbose else logging.INFO)

    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(logging.DEBUG if verbose else logging.INFO)

    fmt = logging.Formatter(
        "%(asctime)s │ %(levelname)-7s │ %(message)s",
        datefmt="%H:%M:%S",
    )
    handler.setFormatter(fmt)
    logger.addHandler(handler)
    return logger


log = setup_logging()


# ---------------------------------------------------------------------------
#  Utility: Timer decorator
# ---------------------------------------------------------------------------


class StepTimer:
    """Context manager that logs execution time for a pipeline step."""

    def __init__(self, step_name: str):
        self.step_name = step_name
        self.elapsed = 0.0

    def __enter__(self):
        log.info(f"⏳ [{self.step_name}] Starting...")
        self.start = time.perf_counter()
        return self

    def __exit__(self, *args):
        self.elapsed = time.perf_counter() - self.start
        log.info(f"✅ [{self.step_name}] Completed in {self.elapsed:.2f}s")


# ---------------------------------------------------------------------------
#  Step 0: Load API Keys
# ---------------------------------------------------------------------------


def load_api_keys() -> dict:
    """Load API keys from environment or .env file."""
    try:
        from dotenv import load_dotenv
        env_path = SCRIPT_DIR / ".env"
        if env_path.exists():
            load_dotenv(env_path)
            log.debug("Loaded .env file")
    except ImportError:
        log.debug("python-dotenv not installed, using environment variables only")

    keys = {
        "gemini": os.getenv("GEMINI_API_KEY", ""),
        "kling": os.getenv("KLING_API_KEY", ""),
        "synclabs": os.getenv("SYNCLABS_API_KEY", ""),
    }

    configured = [k for k, v in keys.items() if v and not v.startswith("your_")]
    if configured:
        log.info(f"🔑 API keys loaded: {', '.join(configured)}")
    else:
        log.info("🔑 No API keys configured (mock mode recommended)")

    return keys


# ═══════════════════════════════════════════════════════════════════════════
#  STEP 1: PROMPT CONSTRUCTION
# ═══════════════════════════════════════════════════════════════════════════


def dice_roll_modifier(api_key: str = "", mock: bool = False) -> str:
    """
    Generate a random, highly visual 3-5 word aesthetic modifier using
    Google Gemini Flash. If no API key is available or mock mode is on,
    falls back to a curated random selection.

    Args:
        api_key: Google Gemini API key
        mock: If True, skip the LLM call and use a random preset

    Returns:
        A short aesthetic modifier string (e.g., "in golden hour neon noir")
    """
    # ── Curated fallback pool ──────────────────────────────────────────
    FALLBACK_MODIFIERS = [
        "in cyberpunk neon rain",
        "in golden hour dreamscape",
        "in vaporwave chrome aesthetic",
        "in lo-fi anime sunset",
        "in glitchcore digital decay",
        "in aurora borealis fantasy",
        "in retro synthwave desert",
        "in dark academia moonlight",
        "in Y2K holographic shimmer",
        "in solarpunk garden utopia",
        "in noir cinema smoke",
        "in pastel ukiyo-e watercolor",
        "in brutalist concrete jungle",
        "in ethereal glass cathedral",
        "in cosmic dust nebula",
        "in bioluminescent deep ocean",
        "in Art Deco gold leaf",
        "in pixel art 16-bit world",
        "in surrealist melting chrome",
        "in Memphis design carnival",
    ]

    # ── Mock / no-key path ─────────────────────────────────────────────
    if mock or not api_key or api_key.startswith("your_"):
        modifier = random.choice(FALLBACK_MODIFIERS)
        log.info(f"🎲 Dice Roll (local): \"{modifier}\"")
        return modifier

    # ── Live Gemini Flash call ─────────────────────────────────────────
    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.0-flash")

        system_prompt = (
            "You are a creative director for music videos. Generate exactly ONE "
            "short visual aesthetic modifier phrase (3-5 words) that would create "
            "a stunning, highly shareable music video scene. The phrase must start "
            "with 'in' and describe a visual style, mood, or setting. Examples: "
            "'in cyberpunk neon rain', 'in golden hour dreamscape', "
            "'in vaporwave chrome aesthetic'. Return ONLY the phrase, nothing else. "
            "No quotes, no explanation, no punctuation at the end."
        )

        response = model.generate_content(
            system_prompt,
            generation_config=genai.GenerationConfig(
                temperature=1.2,     # high creativity
                max_output_tokens=30,
                top_p=0.95,
                top_k=40,
            ),
        )

        modifier = response.text.strip().strip('"').strip("'").strip(".")
        # Validate: must start with "in" and be 3-7 words
        words = modifier.split()
        if len(words) < 3 or len(words) > 7:
            log.warning(f"LLM returned unusual modifier ({len(words)} words), using fallback")
            modifier = random.choice(FALLBACK_MODIFIERS)
        elif not modifier.lower().startswith("in "):
            modifier = "in " + modifier

        log.info(f"🎲 Dice Roll (Gemini): \"{modifier}\"")
        return modifier

    except Exception as e:
        log.warning(f"Gemini API error: {e} — falling back to local dice roll")
        modifier = random.choice(FALLBACK_MODIFIERS)
        log.info(f"🎲 Dice Roll (fallback): \"{modifier}\"")
        return modifier


def construct_master_prompt(
    base_prompt: str,
    modifier: str,
) -> str:
    """
    Combine the artist's base prompt with the fan/dice-roll modifier into
    a single, optimized master prompt for the Image-to-Video API.

    Args:
        base_prompt: The artist's foundational scene description
        modifier: The fan's style modifier or LLM-generated dice roll

    Returns:
        A fully formatted master prompt string
    """
    # Clean inputs
    base = base_prompt.strip().rstrip(".")
    mod = modifier.strip().rstrip(".")

    # Build the master prompt with cinematic quality boosters
    master_prompt = (
        f"{base}, {mod}. "
        f"Cinematic quality, smooth motion, 9:16 vertical composition, "
        f"professional lighting, hyper-detailed, trending on social media."
    )

    log.info(f"📝 Master Prompt: \"{master_prompt}\"")
    return master_prompt


# ═══════════════════════════════════════════════════════════════════════════
#  STEP 2: IMAGE-TO-VIDEO GENERATION (Kling AI 3.0)
# ═══════════════════════════════════════════════════════════════════════════


def generate_video(
    artist_image_path: str,
    master_prompt: str,
    api_key: str = "",
    mock: bool = False,
) -> str:
    """
    Generate a 15-second 9:16 video from a reference image and prompt.

    Uses Kling AI 3.0 via fal.ai API. In mock mode, returns a local
    dummy video file for testing the downstream pipeline.

    Args:
        artist_image_path: Path to the artist's reference image
        master_prompt: The combined prompt string
        api_key: Kling/fal.ai API key
        mock: If True, return dummy video path

    Returns:
        Path to the generated video file
    """
    output_path = str(OUTPUT_DIR / "temp_raw_video.mp4")

    # ── Mock mode ──────────────────────────────────────────────────────
    if mock:
        log.info("🎬 [Video Gen] MOCK MODE — using dummy video")
        dummy = str(DUMMY_VIDEO_PATH)
        if not os.path.exists(dummy):
            log.warning(f"Dummy video not found at {dummy}, run create_test_assets.py first")
            # Create minimal fallback
            _create_minimal_dummy_video(output_path)
        else:
            shutil.copy2(dummy, output_path)
        return output_path

    # ── Live API call (Kling 3.0 via fal.ai) ──────────────────────────
    log.info("🎬 [Video Gen] Calling Kling AI 3.0 API...")

    # Read and encode the image
    import base64
    with open(artist_image_path, "rb") as f:
        image_b64 = base64.b64encode(f.read()).decode("utf-8")

    # Determine image MIME type
    ext = Path(artist_image_path).suffix.lower()
    mime_map = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}
    mime_type = mime_map.get(ext, "image/png")
    image_data_url = f"data:{mime_type};base64,{image_b64}"

    headers = {
        "Authorization": f"Key {api_key}",
        "Content-Type": "application/json",
    }

    payload = {
        "prompt": master_prompt,
        "image_url": image_data_url,
        "duration": "15",             # 15-second clip
        "aspect_ratio": "9:16",       # vertical
    }

    try:
        # Submit generation request
        response = requests.post(
            KLING_API_ENDPOINT,
            headers=headers,
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
        result = response.json()

        # Poll for completion (fal.ai returns a request ID for async)
        # This is a simplified polling loop — production code should use
        # webhooks or fal.ai's queue subscription
        request_id = result.get("request_id", "")
        if request_id:
            video_url = _poll_for_completion(request_id, api_key)
        else:
            video_url = result.get("video", {}).get("url", "")
            if not video_url:
                video_url = result.get("output", {}).get("video_url", "")

        if not video_url:
            raise ValueError(f"No video URL in API response: {json.dumps(result)[:500]}")

        # Download the video
        log.info(f"📥 Downloading generated video...")
        video_response = requests.get(video_url, stream=True, timeout=120)
        video_response.raise_for_status()
        with open(output_path, "wb") as f:
            for chunk in video_response.iter_content(chunk_size=8192):
                f.write(chunk)

        log.info(f"✅ Video saved to {output_path}")
        return output_path

    except requests.exceptions.RequestException as e:
        log.error(f"❌ Kling API request failed: {e}")
        raise
    except Exception as e:
        log.error(f"❌ Video generation error: {e}")
        raise


def _poll_for_completion(
    request_id: str,
    api_key: str,
    max_wait: int = 600,
    interval: int = 10,
) -> str:
    """Poll fal.ai for async job completion. Returns the video URL."""
    status_url = f"https://fal.run/fal-ai/kling-video/requests/{request_id}/status"
    headers = {"Authorization": f"Key {api_key}"}

    elapsed = 0
    while elapsed < max_wait:
        resp = requests.get(status_url, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        status = data.get("status", "")

        if status == "COMPLETED":
            video_url = data.get("output", {}).get("video_url", "")
            if video_url:
                return video_url
            raise ValueError("Job completed but no video URL returned")
        elif status in ("FAILED", "CANCELLED"):
            raise RuntimeError(f"Kling job {status}: {data.get('error', 'unknown')}")

        log.debug(f"  Polling... status={status}, elapsed={elapsed}s")
        time.sleep(interval)
        elapsed += interval

    raise TimeoutError(f"Kling video generation timed out after {max_wait}s")


def _create_minimal_dummy_video(output_path: str):
    """Create a minimal dummy MP4 using ffmpeg."""
    import subprocess

    subprocess.run(
        [
            "ffmpeg", "-y",
            "-f", "lavfi", "-i", f"color=c=0x0C0A18:s={TARGET_WIDTH}x{TARGET_HEIGHT}:d={TARGET_DURATION}:r={TARGET_FPS}",
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
            "-t", str(TARGET_DURATION),
            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28",
            "-c:a", "aac", "-b:a", "128k",
            "-pix_fmt", "yuv420p",
            "-shortest",
            output_path,
        ],
        capture_output=True,
        timeout=30,
    )


# ═══════════════════════════════════════════════════════════════════════════
#  STEP 3: LIP-SYNC (SyncLabs Lipsync-2-Pro)
# ═══════════════════════════════════════════════════════════════════════════


def lip_sync_video(
    video_path: str,
    audio_path: str,
    api_key: str = "",
    mock: bool = False,
) -> str:
    """
    Send the generated video and audio hook to SyncLabs for lip-syncing.

    In mock mode, simply returns the input video path (no lip-sync applied),
    allowing the rest of the pipeline to be tested.

    Args:
        video_path: Path to the generated video
        audio_path: Path to the 15-second audio hook
        api_key: SyncLabs API key
        mock: If True, skip the API call

    Returns:
        Path to the lip-synced video file
    """
    output_path = str(OUTPUT_DIR / "temp_lipsync_video.mp4")

    # ── Mock mode ──────────────────────────────────────────────────────
    if mock:
        log.info("👄 [Lip-Sync] MOCK MODE — passing through video unchanged")
        shutil.copy2(video_path, output_path)
        return output_path

    # ── Live API call (SyncLabs) ──────────────────────────────────────
    log.info("👄 [Lip-Sync] Calling SyncLabs API...")

    import base64

    # Encode video and audio as base64
    with open(video_path, "rb") as f:
        video_b64 = base64.b64encode(f.read()).decode("utf-8")
    with open(audio_path, "rb") as f:
        audio_b64 = base64.b64encode(f.read()).decode("utf-8")

    headers = {
        "x-api-key": api_key,
        "Content-Type": "application/json",
    }

    payload = {
        "model": "lipsync-2-pro",
        "input": [
            {
                "type": "video",
                "url": f"data:video/mp4;base64,{video_b64}",
            },
            {
                "type": "audio",
                "url": f"data:audio/wav;base64,{audio_b64}",
            },
        ],
        "options": {
            "output_format": "mp4",
            "active_speaker": True,     # auto-detect the speaking face
        },
    }

    try:
        response = requests.post(
            SYNCLABS_API_ENDPOINT,
            headers=headers,
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
        result = response.json()

        # SyncLabs returns an async job — poll for completion
        job_id = result.get("id", "")
        if not job_id:
            raise ValueError(f"No job ID in SyncLabs response: {result}")

        video_url = _poll_synclabs(job_id, api_key)

        # Download the lip-synced video
        log.info("📥 Downloading lip-synced video...")
        video_response = requests.get(video_url, stream=True, timeout=120)
        video_response.raise_for_status()
        with open(output_path, "wb") as f:
            for chunk in video_response.iter_content(chunk_size=8192):
                f.write(chunk)

        log.info(f"✅ Lip-synced video saved to {output_path}")
        return output_path

    except requests.exceptions.RequestException as e:
        log.error(f"❌ SyncLabs API request failed: {e}")
        raise
    except Exception as e:
        log.error(f"❌ Lip-sync error: {e}")
        raise


def _poll_synclabs(
    job_id: str,
    api_key: str,
    max_wait: int = 300,
    interval: int = 5,
) -> str:
    """Poll SyncLabs for job completion. Returns the output video URL."""
    status_url = f"https://api.sync.so/v2/generate/{job_id}"
    headers = {"x-api-key": api_key}

    elapsed = 0
    while elapsed < max_wait:
        resp = requests.get(status_url, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        status = data.get("status", "")

        if status == "COMPLETED":
            output_url = data.get("output_url", "") or data.get("outputUrl", "")
            if output_url:
                return output_url
            raise ValueError("SyncLabs job completed but no output URL")
        elif status in ("FAILED", "REJECTED"):
            raise RuntimeError(f"SyncLabs job {status}: {data.get('error', 'unknown')}")

        log.debug(f"  SyncLabs polling... status={status}, elapsed={elapsed}s")
        time.sleep(interval)
        elapsed += interval

    raise TimeoutError(f"SyncLabs lip-sync timed out after {max_wait}s")


# ═══════════════════════════════════════════════════════════════════════════
#  STEP 4: FFMPEG POST-PROCESSING
# ═══════════════════════════════════════════════════════════════════════════


def ffmpeg_post_process(
    video_path: str,
    audio_path: str,
    watermark_path: str,
    output_path: str,
) -> str:
    """
    Final post-processing using FFmpeg:
      1. Force crop/scale video to exactly 1080x1920 (9:16)
      2. Mux with the original high-quality audio hook
      3. Overlay transparent watermark in bottom-right (80% opacity)
      4. Export as final_social_ready.mp4

    Args:
        video_path: Path to the lip-synced video
        audio_path: Path to the original audio hook (.mp3 or .wav)
        watermark_path: Path to the transparent watermark PNG
        output_path: Final output file path

    Returns:
        Path to the final output video
    """
    import ffmpeg

    log.info("🎞️  [Post-Processing] Running FFmpeg pipeline...")

    # ── Input streams ──────────────────────────────────────────────────
    video_input = ffmpeg.input(video_path)
    audio_input = ffmpeg.input(audio_path)

    # ── Step 1: Scale and crop to exactly 1080x1920 ───────────────────
    # Scale to fill the frame, then center-crop any excess
    video_scaled = (
        video_input.video
        .filter("scale", w=TARGET_WIDTH, h=TARGET_HEIGHT, force_original_aspect_ratio="increase")
        .filter("crop", w=TARGET_WIDTH, h=TARGET_HEIGHT)
        .filter("setsar", sar="1/1")
        .filter("fps", fps=TARGET_FPS)
    )

    # ── Step 2: Watermark overlay ─────────────────────────────────────
    if os.path.exists(watermark_path):
        watermark_input = ffmpeg.input(watermark_path)

        # Apply opacity to the watermark
        watermark_with_opacity = watermark_input.filter(
            "colorchannelmixer",
            aa=WATERMARK_OPACITY,
        )

        # Overlay in bottom-right corner with margin
        video_with_watermark = ffmpeg.overlay(
            video_scaled,
            watermark_with_opacity,
            x=f"W-w-{WATERMARK_MARGIN}",
            y=f"H-h-{WATERMARK_MARGIN}",
            format="auto",
        )
    else:
        log.warning(f"⚠ Watermark not found at {watermark_path}, skipping overlay")
        video_with_watermark = video_scaled

    # ── Step 3: Trim audio to target duration ─────────────────────────
    audio_trimmed = audio_input.audio.filter("atrim", duration=TARGET_DURATION)

    # ── Step 4: Mux and export ────────────────────────────────────────
    try:
        output = ffmpeg.output(
            video_with_watermark,
            audio_trimmed,
            output_path,
            vcodec="libx264",
            acodec="aac",
            video_bitrate="4M",
            audio_bitrate="192k",
            pix_fmt="yuv420p",
            t=TARGET_DURATION,
            movflags="+faststart",     # web-optimized
            **{"shortest": None},      # sync to shortest stream
        ).overwrite_output()

        log.debug(f"FFmpeg command: {' '.join(output.compile())}")
        output.run(quiet=True)

    except ffmpeg.Error as e:
        stderr = e.stderr.decode("utf-8") if e.stderr else "unknown error"
        log.error(f"❌ FFmpeg error: {stderr[:500]}")
        raise

    # ── Verify output ─────────────────────────────────────────────────
    if os.path.exists(output_path):
        size_mb = os.path.getsize(output_path) / (1024 * 1024)
        log.info(f"✅ Final video exported: {output_path} ({size_mb:.1f} MB)")
    else:
        raise FileNotFoundError(f"FFmpeg output not created: {output_path}")

    return output_path


# ═══════════════════════════════════════════════════════════════════════════
#  MAIN ORCHESTRATOR
# ═══════════════════════════════════════════════════════════════════════════


def run_pipeline(args: argparse.Namespace) -> str:
    """
    Main pipeline orchestrator. Runs all steps in sequence with timing.

    Args:
        args: Parsed CLI arguments

    Returns:
        Path to the final output video
    """
    pipeline_start = time.perf_counter()
    timings = {}

    print()
    print("╔══════════════════════════════════════════════════════════════════╗")
    print("║            ★  STARCHILD VIDEO PIPELINE  ★                     ║")
    print("╠══════════════════════════════════════════════════════════════════╣")
    mode_label = "MOCK (local testing)" if args.mock else "LIVE (API calls)"
    print(f"║  Mode:     {mode_label:<42} ║")
    print(f"║  Started:  {datetime.now().strftime('%Y-%m-%d %H:%M:%S'):<42} ║")
    print("╚══════════════════════════════════════════════════════════════════╝")
    print()

    # Ensure output directory exists
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Load API keys
    api_keys = load_api_keys()

    # ── Validate inputs ───────────────────────────────────────────────
    if not os.path.exists(args.artist_image):
        raise FileNotFoundError(f"Artist image not found: {args.artist_image}")
    if not os.path.exists(args.audio_hook):
        raise FileNotFoundError(f"Audio hook not found: {args.audio_hook}")

    # ── STEP 1: Prompt Construction ───────────────────────────────────
    with StepTimer("Prompt Construction") as t:
        if args.dice_roll:
            modifier = dice_roll_modifier(
                api_key=api_keys["gemini"],
                mock=args.mock,
            )
        else:
            modifier = args.fan_modifier or "in a cinematic style"

        master_prompt = construct_master_prompt(args.base_prompt, modifier)
    timings["1_prompt"] = t.elapsed

    # ── STEP 2: Image-to-Video Generation ─────────────────────────────
    with StepTimer("Video Generation") as t:
        raw_video_path = generate_video(
            artist_image_path=args.artist_image,
            master_prompt=master_prompt,
            api_key=api_keys["kling"],
            mock=args.mock,
        )
    timings["2_video_gen"] = t.elapsed

    # ── STEP 3: Lip-Sync ─────────────────────────────────────────────
    with StepTimer("Lip-Sync") as t:
        lipsync_video_path = lip_sync_video(
            video_path=raw_video_path,
            audio_path=args.audio_hook,
            api_key=api_keys["synclabs"],
            mock=args.mock,
        )
    timings["3_lip_sync"] = t.elapsed

    # ── STEP 4: FFmpeg Post-Processing ────────────────────────────────
    final_output = str(OUTPUT_DIR / "final_social_ready.mp4")
    with StepTimer("Post-Processing") as t:
        ffmpeg_post_process(
            video_path=lipsync_video_path,
            audio_path=args.audio_hook,
            watermark_path=str(args.watermark or WATERMARK_PATH),
            output_path=final_output,
        )
    timings["4_post_process"] = t.elapsed

    # ── Cleanup temp files ────────────────────────────────────────────
    for temp_file in ["temp_raw_video.mp4", "temp_lipsync_video.mp4"]:
        temp_path = OUTPUT_DIR / temp_file
        if temp_path.exists():
            temp_path.unlink()
            log.debug(f"Cleaned up {temp_path}")

    # ── Final Report ──────────────────────────────────────────────────
    total_time = time.perf_counter() - pipeline_start

    print()
    print("╔══════════════════════════════════════════════════════════════════╗")
    print("║                    PIPELINE COMPLETE ✅                        ║")
    print("╠══════════════════════════════════════════════════════════════════╣")
    for step_name, elapsed in timings.items():
        label = step_name.split("_", 1)[1].replace("_", " ").title()
        print(f"║  {label:<25} {elapsed:>8.2f}s                         ║")
    print("╠══════════════════════════════════════════════════════════════════╣")
    print(f"║  TOTAL EXECUTION TIME       {total_time:>8.2f}s                         ║")
    print(f"║  OUTPUT: {str(final_output):<53} ║")
    print("╚══════════════════════════════════════════════════════════════════╝")
    print()

    return final_output


# ═══════════════════════════════════════════════════════════════════════════
#  CLI INTERFACE
# ═══════════════════════════════════════════════════════════════════════════


def parse_args() -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="★ Starchild Video Pipeline — generate lip-synced social videos",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Mock mode with fan modifier:
  python starchild_pipeline.py \\
    --artist-image assets/test_artist_image.png \\
    --base-prompt "A character walking down the Las Vegas Strip" \\
    --fan-modifier "in a cyberpunk anime style" \\
    --audio-hook assets/test_audio_hook.wav \\
    --mock

  # Mock mode with dice roll:
  python starchild_pipeline.py \\
    --artist-image assets/test_artist_image.png \\
    --base-prompt "A character walking down the Las Vegas Strip" \\
    --dice-roll \\
    --audio-hook assets/test_audio_hook.wav \\
    --mock
        """,
    )

    # Required inputs
    parser.add_argument(
        "--artist-image",
        required=True,
        help="Path to the artist's reference image (JPG/PNG)",
    )
    parser.add_argument(
        "--base-prompt",
        required=True,
        help='Artist base prompt (e.g., "A character walking down the Las Vegas Strip")',
    )
    parser.add_argument(
        "--audio-hook",
        required=True,
        help="Path to the 15-second audio hook (.mp3 or .wav)",
    )

    # Modifier options (mutually exclusive)
    modifier_group = parser.add_mutually_exclusive_group(required=True)
    modifier_group.add_argument(
        "--fan-modifier",
        type=str,
        help='Fan modifier text (e.g., "in a cyberpunk anime style")',
    )
    modifier_group.add_argument(
        "--dice-roll",
        action="store_true",
        help="Use LLM to randomly generate a visual modifier",
    )

    # Optional
    parser.add_argument(
        "--mock",
        action="store_true",
        default=False,
        help="Run in mock mode (no API calls, uses local dummy files)",
    )
    parser.add_argument(
        "--watermark",
        type=str,
        default=None,
        help="Path to custom watermark PNG (default: assets/starchild_watermark.png)",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        default=False,
        help="Enable verbose/debug logging",
    )

    return parser.parse_args()


# ═══════════════════════════════════════════════════════════════════════════
#  ENTRY POINT
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    args = parse_args()

    if args.verbose:
        # Reconfigure the logger for verbose output
        logger = logging.getLogger("starchild")
        logger.setLevel(logging.DEBUG)
        for handler in logger.handlers:
            handler.setLevel(logging.DEBUG)

    try:
        final_video = run_pipeline(args)
        sys.exit(0)
    except KeyboardInterrupt:
        log.warning("\n⚠ Pipeline interrupted by user")
        sys.exit(130)
    except FileNotFoundError as e:
        log.error(f"❌ File not found: {e}")
        sys.exit(1)
    except Exception as e:
        log.error(f"❌ Pipeline failed: {e}")
        if args.verbose:
            import traceback
            traceback.print_exc()
        sys.exit(1)
