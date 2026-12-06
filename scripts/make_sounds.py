"""sound_src/（Codex がダウンロードした音ズ素材・Audiostock）から、Web 用の短く軽い MP3 を public/sound/ に作る。
元のファイルは触らない。使い方: python scripts/make_sounds.py
- 頭の無音を切る → 最大の長さで切る → 最後をフェードアウト → 音の大きさ（ラウドネス）をそろえる → モノラル 96kbps MP3
- どのファイルを使うかは PICKS（キーごとに候補を順に探し、最初に見つかったもの）。
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'sound_src'
OUT = ROOT / 'public' / 'sound'
OUT.mkdir(parents=True, exist_ok=True)

# key: (素材番号の候補（先頭から優先）, 最大の長さ秒, 目標ラウドネス LUFS)
# 小さい操作音は小さめ、上のレア度ほど長く大きく
PICKS = {
    'tap': (['847962', '130310'], 0.25, -20),
    'tearTick': (['1425575'], 0.12, -24),
    'tear': (['670969', '957501'], 0.8, -17),
    'flip': (['64427', '48966'], 0.35, -20),
    'tension': (['1408283', '40331'], 1.4, -19),
    'promote': (['1673610', '150303'], 1.2, -16),
    'reveal_N': (['1111414'], 1.0, -19),
    'reveal_R': (['138772'], 1.0, -18),
    'reveal_HR': (['218673'], 1.4, -17),
    'reveal_SR': (['953802'], 1.8, -16),
    'reveal_SSR': (['1488070', '997678'], 2.2, -15),
    'reveal_UR': (['819938'], 3.0, -14),
    'reveal_LR': (['1701940', '11650'], 4.0, -14),
    'reveal_GOD': (['1445328'], 5.0, -13),
    'god_hit': (['57538'], 2.5, -13),
    'fresh': (['224300'], 0.8, -19),
    'coin': (['1701652', '1090685'], 0.8, -19),
    'unlock': (['824751', '1376197'], 4.0, -15),
    'burst': (['155351'], 2.0, -18),
    'tier': (['130310'], 0.35, -17),  # 再生回数のカウンターがランクの境目を越えたとき（ピコンッ）
}


def find(num):
    for p in sorted(SRC.rglob('*.mp3')):
        if p.name.split('_')[0] == num:
            return p
    return None


def duration(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', str(p)], capture_output=True, text=True)
    return float(json.loads(r.stdout)['format']['duration'])


def duration_raw(p):
    try:
        return duration(p)
    except Exception:
        return 99.0


def measure(p):
    """(integrated LUFS or None, true peak dBFS)"""
    import re
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(p), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    i = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    pk = re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', r.stderr)
    integ = float(i[-1]) if i else None
    peak = float(pk[-1]) if pk and pk[-1] != '-inf' else -30.0
    return integ, peak


result = {}
missing = []
for key, (nums, max_len, lufs) in PICKS.items():
    src = next((p for n in nums if (p := find(n))), None)
    if not src:
        missing.append(f'{key}（{"・".join(nums)}）')
        continue
    out = OUT / f'{key}.mp3'
    tmp = OUT / f'_{key}.wav'
    fade = min(0.25, max_len * 0.3)
    # 1) 頭の無音を切り、長さを切り、終わりをフェード（モノラルの一時 WAV）
    af1 = (
        'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.01,'
        f'atrim=0:{max_len},asetpts=N/SR/TB,'
        f'afade=t=out:st={max(0, min(max_len, duration_raw(src)) - fade):.2f}:d={fade:.2f}'
    )
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-af', af1, '-ac', '1', '-ar', '44100', str(tmp)], check=True)
    # 2) 測って、必要なだけ音量を上げ下げ（短すぎて LUFS が測れない音は、ピークを目標 -3dBFS＋場面の差に合わせる）
    integ, peak = measure(tmp)
    if integ is not None and integ > -60:
        gain = lufs - integ
    else:
        gain = (-3 + (lufs + 16) * 0.6) - peak
    gain = min(gain, -1.0 - peak + 12)  # 上げすぎない
    af2 = f'volume={gain:.2f}dB,alimiter=limit=0.84:attack=2:release=40:level=disabled'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(tmp), '-af', af2, '-ac', '1', '-ar', '44100', '-b:a', '96k', str(out)], check=True)
    tmp.unlink()
    result[key] = {'src': f'sound/{key}.mp3', 'from': src.name, 'sec': round(duration(out), 2), 'kb': out.stat().st_size // 1024}
    print(f'{key:12s} {result[key]["sec"]:5.2f}s {result[key]["kb"]:4d}KB  <- {src.name}')

(ROOT / 'data' / 'sound_sources.json').write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8')
total = sum(v['kb'] for v in result.values())
print(f'計 {len(result)} 個・{total}KB')
if missing:
    print('見つからない：' + '、'.join(missing))
    sys.exit(1 if not result else 0)
