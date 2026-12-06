"""public/sound/*.mp3 の音の大きさ（LUFS）とピークを測る。"""
import re
import subprocess
from pathlib import Path

for p in sorted((Path(__file__).resolve().parent.parent / 'public' / 'sound').glob('*.mp3')):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(p), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    s = r.stderr
    i = re.findall(r'I:\s+(-?[\d.]+) LUFS', s)
    pk = re.findall(r'Peak:\s+(-?[\d.inf]+) dBFS', s)
    print(f'{p.stem:12s} I={i[-1] if i else "?":>6} LUFS  peak={pk[-1] if pk else "?":>6} dBFS')
