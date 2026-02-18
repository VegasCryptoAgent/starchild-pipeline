#!/usr/bin/env python3
"""
Generate placeholder test assets for local pipeline testing.
Run once: python create_test_assets.py
"""

import os
import struct
import wave

ASSETS_DIR = os.path.join(os.path.dirname(__file__), "assets")
os.makedirs(ASSETS_DIR, exist_ok=True)


def create_test_image():
    """Create a minimal 1080x1920 PNG test image (solid dark gradient)."""
    try:
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new("RGB", (1080, 1920), color=(12, 10, 24))
        draw = ImageDraw.Draw(img)

        # Draw a subtle gradient overlay
        for y in range(1920):
            alpha = int(40 * (y / 1920))
            draw.line([(0, y), (1080, y)], fill=(12 + alpha, 10 + alpha, 24 + alpha))

        # Add "TEST IMAGE" text
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 64)
        except (OSError, IOError):
            font = ImageFont.load_default()

        draw.text((540, 960), "TEST ARTIST\nIMAGE", fill=(180, 160, 255), font=font, anchor="mm")

        path = os.path.join(ASSETS_DIR, "test_artist_image.png")
        img.save(path)
        print(f"  ✓ Created {path}")
        return path

    except ImportError:
        print("  ⚠ Pillow not installed, creating minimal PNG")
        # Create a tiny valid PNG as fallback
        path = os.path.join(ASSETS_DIR, "test_artist_image.png")
        _write_minimal_png(path, 1080, 1920, (12, 10, 24))
        print(f"  ✓ Created {path}")
        return path


def create_watermark():
    """Create a transparent PNG watermark with 'STARCHILD' text."""
    try:
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new("RGBA", (400, 120), color=(0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        # Star icon (simple)
        star_x, star_y = 200, 25
        draw.text((star_x, star_y), "★", fill=(255, 255, 255, 200), anchor="mm")

        # Text
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 36)
        except (OSError, IOError):
            font = ImageFont.load_default()

        draw.text(
            (200, 75),
            "STARCHILD",
            fill=(255, 255, 255, 200),
            font=font,
            anchor="mm",
        )

        path = os.path.join(ASSETS_DIR, "starchild_watermark.png")
        img.save(path)
        print(f"  ✓ Created {path}")
        return path

    except ImportError:
        print("  ⚠ Pillow not installed, creating minimal watermark PNG")
        path = os.path.join(ASSETS_DIR, "starchild_watermark.png")
        _write_minimal_png(path, 400, 120, (255, 255, 255))
        print(f"  ✓ Created {path}")
        return path


def create_silent_audio(duration_seconds=15, sample_rate=44100):
    """Create a 15-second silent WAV file."""
    path = os.path.join(ASSETS_DIR, "test_audio_hook.wav")

    num_frames = duration_seconds * sample_rate
    with wave.open(path, "w") as wf:
        wf.setnchannels(2)          # stereo
        wf.setsampwidth(2)          # 16-bit
        wf.setframerate(sample_rate)
        # Write silence (zeros)
        silent_frame = struct.pack("<hh", 0, 0)
        wf.writeframes(silent_frame * num_frames)

    print(f"  ✓ Created {path} ({duration_seconds}s stereo WAV)")
    return path


def create_dummy_video():
    """Create a minimal dummy MP4 for mock API returns using ffmpeg."""
    path = os.path.join(ASSETS_DIR, "dummy_generated_video.mp4")
    if os.path.exists(path):
        print(f"  ✓ Dummy video already exists: {path}")
        return path

    try:
        import subprocess

        result = subprocess.run(
            [
                "ffmpeg", "-y",
                "-f", "lavfi", "-i", f"color=c=0x0C0A18:s=1080x1920:d=15:r=24",
                "-f", "lavfi", "-i", f"anullsrc=r=44100:cl=stereo",
                "-t", "15",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28",
                "-c:a", "aac", "-b:a", "128k",
                "-pix_fmt", "yuv420p",
                "-shortest",
                path,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if result.returncode == 0:
            print(f"  ✓ Created {path} (15s dummy 1080x1920 MP4)")
        else:
            print(f"  ⚠ FFmpeg error: {result.stderr[:200]}")
            # Create an empty file as a last resort
            open(path, "w").close()
            print(f"  ✓ Created empty placeholder: {path}")

    except FileNotFoundError:
        print("  ⚠ ffmpeg not found — install it via: brew install ffmpeg")
        open(path, "w").close()
        print(f"  ✓ Created empty placeholder: {path}")

    return path


def _write_minimal_png(path, width, height, color):
    """Write a minimal valid single-color PNG without Pillow."""
    import zlib

    def chunk(chunk_type, data):
        c = chunk_type + data
        crc = struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)
        return struct.pack(">I", len(data)) + c + crc

    raw_row = b"\x00" + bytes(color) * width
    raw_data = raw_row * height
    compressed = zlib.compress(raw_data)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")  # PNG signature
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)))
        f.write(chunk(b"IDAT", compressed))
        f.write(chunk(b"IEND", b""))


if __name__ == "__main__":
    print("🎬 Creating Starchild test assets...\n")
    create_test_image()
    create_watermark()
    create_silent_audio()
    create_dummy_video()
    print("\n✅ All test assets created in ./assets/")
