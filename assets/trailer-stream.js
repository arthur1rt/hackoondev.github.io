const streamSource = document.querySelector('.trailer-player source[type="application/vnd.apple.mpegurl"]');
const streamVideo = streamSource?.parentElement;

if (streamVideo && !streamVideo.canPlayType(streamSource.type)) {
  const library = new URL('vendor/hls.min.js', document.currentScript.src);
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();

    const script = document.createElement('script');
    script.src = library.href;
    script.addEventListener('load', () => {
      const Hls = globalThis.Hls;
      if (!Hls?.isSupported()) return;

      const player = new Hls({ enableWorker: false, capLevelToPlayerSize: true, maxBufferLength: 8, maxMaxBufferLength: 12 });
      player.loadSource(streamSource.src);
      player.attachMedia(streamVideo);
    }, { once: true });
    document.head.append(script);
  }, { rootMargin: '200px' });
  observer.observe(streamVideo);
}
