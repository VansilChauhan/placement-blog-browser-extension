// Plays the alerts. New post: three short beeps. Your roll number: a rising tune, twice.
const TUNES = {
  post: [[0, 880], [0.25, 880], [0.5, 880]],
  roll: [[0, 660], [0.15, 880], [0.3, 1100], [0.45, 1320], [0.9, 660], [1.05, 880], [1.2, 1100], [1.35, 1320]],
};
chrome.runtime.onMessage.addListener(msg => {
  if (!msg.beep) return;
  const ctx = new AudioContext();
  (TUNES[msg.beep] || TUNES.post).forEach(([t, f]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.3, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t);
    o.stop(ctx.currentTime + t + 0.2);
  });
  setTimeout(() => ctx.close(), 2000);
});
