import { useEffect, useRef } from "react";

export default function ObservatoryBackground() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let targetProgress = 0;
    let progress = 0;
    let duration = 0;
    let frameRequest: number | null = null;

    const scrub = () => {
      frameRequest = null;
      progress += (targetProgress - progress) * 0.14;
      if (Math.abs(targetProgress - progress) < 0.001) progress = targetProgress;
      if (duration > 0) {
        const nextTime = progress * duration;
        if (Math.abs(video.currentTime - nextTime) > 0.045 && !video.seeking) {
          video.currentTime = nextTime;
        }
      }
      if (Math.abs(targetProgress - progress) >= 0.001) {
        frameRequest = window.requestAnimationFrame(scrub);
      }
    };

    const updateScrollTarget = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetProgress = motionPreference.matches
        ? 0
        : Math.min(1, Math.max(0, window.scrollY / maxScroll));
      if (frameRequest === null) frameRequest = window.requestAnimationFrame(scrub);
    };
    const onLoadedMetadata = () => {
      duration = Number.isFinite(video.duration) ? video.duration : 0;
      updateScrollTarget();
    };
    const onSeeked = () => {
      if (Math.abs(video.currentTime - targetProgress * duration) > 0.045) updateScrollTarget();
    };
    const onMotionPreference = () => updateScrollTarget();
    const onMediaError = () => console.error("The AstroStocks cinematic video could not be loaded.", video.error);

    window.addEventListener("scroll", updateScrollTarget, { passive: true });
    window.addEventListener("resize", updateScrollTarget);
    motionPreference.addEventListener("change", onMotionPreference);
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onMediaError);
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) onLoadedMetadata();
    updateScrollTarget();

    return () => {
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("resize", updateScrollTarget);
      motionPreference.removeEventListener("change", onMotionPreference);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onMediaError);
      if (frameRequest !== null) window.cancelAnimationFrame(frameRequest);
    };
  }, []);

  return (
    <div className="cinematic-background" aria-hidden="true">
      <video
        ref={videoRef}
        src="/media/celestial-observatory.mp4"
        muted
        playsInline
        preload="metadata"
        onPlay={(event) => event.currentTarget.pause()}
        onError={(event) => console.error("The AstroStocks cinematic video could not be loaded.", event.currentTarget.error)}
      />
      <div />
    </div>
  );
}
