// 当たった曲を YouTube 公式の埋め込み（IFrame Player API）で流す。音源はダウンロードしない。
// iPhone などで音つきの自動再生が止められたら、音なしで再生 →「音を出す」を 1 タップ、それも止められたら「▶ 聴く」。
let apiP = null;
let current = null;

/** API を読み込む。引くボタンのタップから呼ぶ（結果が出るまでに読み終わるように） */
export function loadYT() {
  if (apiP) return apiP;
  apiP = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      apiP = null;
      reject(new Error('iframe_api'));
    };
    document.head.append(s);
  });
  return apiP;
}

export const pauseCurrent = () => {
  try {
    current?.pauseVideo();
  } catch {}
};

/**
 * el の中にプレイヤーを作り、delay ミリ秒後に再生する。
 * onState: 'playing' | 'muted'（音なしで再生中）| 'blocked'（自動再生できない）| 'error'
 */
export async function mountPlayer(el, id, { delay = 0, muted = false, autoplay = true, onState } = {}) {
  const startAt = performance.now() + delay;
  const YT = await loadYT();
  if (!el.isConnected) return null;
  const div = document.createElement('div');
  el.append(div);
  return new Promise((resolve) => {
    const p = new YT.Player(div, {
      host: 'https://www.youtube-nocookie.com',
      videoId: id,
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, autoplay: 0, origin: location.origin },
      events: {
        onReady: () => {
          current = p;
          if (muted) p.mute();
          resolve(p);
          if (!autoplay) return;
          setTimeout(() => {
            if (!el.isConnected) return;
            p.playVideo();
            // 2 秒たっても始まらなければ、音なしで試す
            setTimeout(() => {
              if (!el.isConnected || p.getPlayerState() === 1) return;
              p.mute();
              p.playVideo();
              setTimeout(() => {
                if (el.isConnected && p.getPlayerState() !== 1) onState?.('blocked');
              }, 1500);
            }, 2000);
          }, Math.max(0, startAt - performance.now()));
        },
        onStateChange: (e) => {
          if (e.data === 1) onState?.(p.isMuted() ? 'muted' : 'playing');
        },
        onError: () => onState?.('error'),
      },
    });
  });
}
