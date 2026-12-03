from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "SKILLSPHERE_PROJECT_OVERVIEW_720P.mp4"
WIDTH, HEIGHT, FPS = 1280, 720, 10
FONT_DIR = Path("C:/Windows/Fonts")


def font(name, size):
    return ImageFont.truetype(str(FONT_DIR / name), size)


TITLE = font("arialbd.ttf", 54)
HEAD = font("arialbd.ttf", 40)
BODY = font("arial.ttf", 29)
SMALL = font("arial.ttf", 20)
ACCENT = (50, 220, 207)
WHITE = (242, 248, 255)
MUTED = (174, 194, 213)
BG = (7, 16, 30)

slides = [
    ("SkillSphere", "A Web3 innovation and collaboration ecosystem", ["Projects  |  Governance  |  Funding  |  NFT certificates"]),
    ("One connected platform", "React + Vite client  •  Express API  •  MongoDB", ["Solidity contracts  •  ethers.js  •  MetaMask  •  Ganache"]),
    ("Build and submit", "Create a project and share its progress", ["Upload work, manage your profile, and collaborate with AI tools"]),
    ("Govern together", "DAO proposals and wallet-based participation", ["Transparent votes with contract events and live updates"]),
    ("Fund ideas", "Crowdfunding campaigns connect innovators and backers", ["Contributions and campaign activity use the blockchain workflow"]),
    ("Earn verified credentials", "Certificate requests begin as pending", ["Admin review → approval → NFT mint → transaction proof → certificate"]),
    ("Ready for local development", "Run MongoDB and Ganache, deploy contracts, then start the API and web client", ["Project guide: SKILLSPHERE_PROJECT_DOCUMENTATION.md"]),
]


def draw_slide(index, title, subtitle, details):
    image = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 15, HEIGHT), fill=ACCENT)
    draw.text((74, 54), "SKILLSPHERE   /   PROJECT OVERVIEW", font=SMALL, fill=ACCENT)
    draw.text((74, 178), title, font=TITLE if index == 0 else HEAD, fill=WHITE)

    subtitle_font = BODY
    max_width = WIDTH - 150
    words = subtitle.split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if draw.textbbox((0, 0), candidate, font=subtitle_font)[2] > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    y = 274
    for line in lines:
        draw.text((78, y), line, font=subtitle_font, fill=MUTED)
        y += 46
    y += 35
    for detail in details:
        draw.rounded_rectangle((78, y + 8, 88, y + 18), radius=5, fill=ACCENT)
        draw.text((108, y), detail, font=SMALL, fill=WHITE)
        y += 42

    draw.line((78, 638, WIDTH - 78, 638), fill=(33, 57, 76), width=2)
    draw.text((78, 657), "Projects  •  DAO  •  Crowdfunding  •  Certificates  •  AI", font=SMALL, fill=MUTED)
    draw.text((WIDTH - 118, 657), f"{index:02d} / {len(slides):02d}", font=SMALL, fill=ACCENT)
    return image


def main():
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    command = [
        ffmpeg, "-y", "-f", "rawvideo", "-pixel_format", "rgb24",
        "-video_size", f"{WIDTH}x{HEIGHT}", "-framerate", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "veryslow", "-tune", "stillimage",
        "-crf", "38", "-maxrate", "28k", "-bufsize", "56k", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(OUTPUT),
    ]
    process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        for index, (title, subtitle, details) in enumerate(slides, start=1):
            frame = draw_slide(index, title, subtitle, details).tobytes()
            for _ in range(15):
                process.stdin.write(frame)
        process.stdin.close()
        error = process.stderr.read().decode("utf-8", errors="replace")
        code = process.wait()
        if code != 0:
            raise RuntimeError(error[-3000:])
    except Exception:
        process.kill()
        raise

    size = OUTPUT.stat().st_size
    print(f"Created: {OUTPUT}")
    print(f"Resolution: {WIDTH}x{HEIGHT}; duration: {len(slides) * 1.5:.1f}s; size: {size:,} bytes")
    if size > 50_000:
        print("WARNING: output exceeds the requested 50 KB limit.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
