(() => {
  "use strict";

  const videos = [
    document.getElementById("videoCrf18"),
    document.getElementById("videoCrf28"),
    document.getElementById("videoCrf38"),
  ].filter(Boolean);

  const playAllBtn = document.getElementById("playAllBtn");
  const pauseAllBtn = document.getElementById("pauseAllBtn");
  const resetAllBtn = document.getElementById("resetAllBtn");
  const syncSeekBar = document.getElementById("syncSeekBar");
  const currentTimeLabel = document.getElementById("currentTimeLabel");
  const durationLabel = document.getElementById("durationLabel");
  const syncStatusText = document.getElementById("syncStatusText");
  const loopToggle = document.getElementById("loopToggle");
  const speedButtons = Array.from(document.querySelectorAll(".speed-btn"));
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeToggleLabel = document.getElementById("themeToggleLabel");

  if (videos.length === 0) return;

  const masterVideo = videos[0];
  let isScrubbing = false;
  let rafId = null;

  function formatTimecode(seconds) {
    const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    const hundredths = Math.floor((safe % 1) * 100);
    return (
      String(mins).padStart(2, "0") +
      ":" +
      String(secs).padStart(2, "0") +
      "." +
      String(hundredths).padStart(2, "0")
    );
  }

  function updateStatus(message, isPlaying = false) {
    if (!syncStatusText) return;
    syncStatusText.textContent = message;
    syncStatusText.classList.toggle("is-playing", isPlaying);
  }

  function syncTimeToAll(targetTime) {
    const clamped = Math.max(0, Number.isFinite(targetTime) ? targetTime : 0);
    videos.forEach((video) => {
      const maxDuration = Number.isFinite(video.duration) ? video.duration : clamped;
      video.currentTime = Math.min(clamped, maxDuration);
    });
    if (syncSeekBar) {
      syncSeekBar.value = String(clamped);
    }
    if (currentTimeLabel) {
      currentTimeLabel.textContent = formatTimecode(clamped);
    }
  }

  function syncUiFromMaster() {
    if (isScrubbing) return;
    const current = masterVideo.currentTime || 0;
    if (syncSeekBar) {
      syncSeekBar.value = String(current);
    }
    if (currentTimeLabel) {
      currentTimeLabel.textContent = formatTimecode(current);
    }
  }

  function correctPlaybackDrift() {
    const anyPlaying = videos.some((video) => !video.paused && !video.ended);
    if (!anyPlaying) {
      rafId = null;
      return;
    }

    const referenceTime = masterVideo.currentTime;
    videos.slice(1).forEach((video) => {
      if (!video.paused && Math.abs(video.currentTime - referenceTime) > 0.08) {
        video.currentTime = referenceTime;
      }
    });

    syncUiFromMaster();
    rafId = window.requestAnimationFrame(correctPlaybackDrift);
  }

  function startSyncLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    rafId = window.requestAnimationFrame(correctPlaybackDrift);
  }

  async function playAllSynchronized() {
    const targetTime = masterVideo.ended ? 0 : masterVideo.currentTime;
    syncTimeToAll(targetTime);

    const playPromises = videos.map((video) => {
      video.muted = true;
      return video.play();
    });

    const results = await Promise.allSettled(playPromises);
    const failed = results.some((result) => result.status === "rejected");

    if (failed) {
      updateStatus("Sebagian browser menunda autoplay; klik putar ulang.", false);
      return;
    }

    updateStatus("Memutar serentak", true);
    startSyncLoop();
  }

  function pauseAllSynchronized() {
    const snapshotTime = masterVideo.currentTime || 0;
    videos.forEach((video) => video.pause());
    syncTimeToAll(snapshotTime);
    updateStatus(`Dijeda di ${formatTimecode(snapshotTime)}`, false);
  }

  function resetAllSynchronized() {
    videos.forEach((video) => video.pause());
    syncTimeToAll(0);
    updateStatus("Direset ke 00:00.00", false);
  }

  function setPlaybackSpeed(rate) {
    videos.forEach((video) => {
      video.playbackRate = rate;
    });
    speedButtons.forEach((btn) => {
      const isSelected = Number(btn.dataset.speed) === rate;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-bs-theme", theme);
    const isDark = theme === "dark";
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute("aria-pressed", String(isDark));
    }
    if (themeToggleLabel) {
      themeToggleLabel.textContent = isDark ? "Mode Terang" : "Mode Gelap";
    }
  }

  // Event listeners for global controls
  if (playAllBtn) {
    playAllBtn.addEventListener("click", playAllSynchronized);
  }

  if (pauseAllBtn) {
    pauseAllBtn.addEventListener("click", pauseAllSynchronized);
  }

  if (resetAllBtn) {
    resetAllBtn.addEventListener("click", resetAllSynchronized);
  }

  if (syncSeekBar) {
    syncSeekBar.addEventListener("input", (event) => {
      isScrubbing = true;
      const target = Number(event.target.value);
      syncTimeToAll(target);
      updateStatus(`Posisi di ${formatTimecode(target)}`, !masterVideo.paused);
    });

    syncSeekBar.addEventListener("change", () => {
      isScrubbing = false;
    });
  }

  if (loopToggle) {
    loopToggle.addEventListener("change", () => {
      const shouldLoop = loopToggle.checked;
      videos.forEach((video) => {
        video.loop = shouldLoop;
      });
    });
  }

  speedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const rate = Number(btn.dataset.speed) || 1;
      setPlaybackSpeed(rate);
      updateStatus(`Kecepatan ${rate}× diterapkan`, !masterVideo.paused);
    });
  });

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-bs-theme") || "dark";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  // Update metadata duration once loaded
  masterVideo.addEventListener("loadedmetadata", () => {
    if (!Number.isFinite(masterVideo.duration)) return;
    if (syncSeekBar) {
      syncSeekBar.max = masterVideo.duration.toFixed(3);
    }
    if (durationLabel) {
      durationLabel.textContent = formatTimecode(masterVideo.duration);
    }
  });

  masterVideo.addEventListener("ended", () => {
    if (!masterVideo.loop) {
      updateStatus("Pemutaran selesai", false);
    }
  });

  // Allow keyboard shortcuts when focus is not inside video/range controls
  document.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select, button, video")) return;
    if (event.code === "KeyR") {
      event.preventDefault();
      resetAllSynchronized();
    }
  });
})();
