/* ═══════════════════════════════════════════
   VOTING DAPP — ui.js
   UI helpers: theme, particles, toasts, bars
   Does NOT touch contract / web3 logic
   ═══════════════════════════════════════════ */

/* ─── THEME TOGGLE ─── */
(function initTheme() {
  const html   = document.documentElement;
  const btn    = document.getElementById('themeToggle');
  const icon   = document.getElementById('themeIcon');
  const saved  = localStorage.getItem('dapp-theme') || 'dark';

  html.setAttribute('data-theme', saved);
  icon.textContent = saved === 'dark' ? '☀️' : '🌙';

  btn.addEventListener('click', () => {
    const current = html.getAttribute('data-theme');
    const next    = current === 'dark' ? 'light' : 'dark';

    html.setAttribute('data-theme', next);
    localStorage.setItem('dapp-theme', next);
    icon.textContent = next === 'dark' ? '☀️' : '🌙';

    // Spin animation
    icon.classList.remove('spinning');
    void icon.offsetWidth; // reflow
    icon.classList.add('spinning');
    icon.addEventListener('animationend', () => icon.classList.remove('spinning'), { once: true });
  });
})();

/* ─── FLOATING PARTICLES ─── */
(function spawnParticles() {
  const container = document.getElementById('particles');
  if (!container) return;

  for (let i = 0; i < 22; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const useAccent2 = Math.random() > 0.6;
    p.style.cssText = [
      `--x: ${Math.random() * 100}%`,
      `--dur: ${12 + Math.random() * 18}s`,
      `--delay: ${Math.random() * 16}s`,
      `--d: ${(Math.random() - 0.5) * 120}px`,
      `background: ${useAccent2 ? 'var(--accent2)' : 'var(--particle)'}`,
      `width: ${1 + Math.random() * 2}px`,
      `height: ${1 + Math.random() * 2}px`,
    ].join(';');
    container.appendChild(p);
  }
})();

/* ─── CONTRACT BADGE — copy on click ─── */
document.getElementById('contractBadge')?.addEventListener('click', () => {
  navigator.clipboard
    .writeText('0x7658229156AE907af326848184a71aFA9F045E01')
    .then(() => showToast('Contract address copied!', 'info'))
    .catch(() => showToast('Could not copy address', 'error'));
});

/* ─── RIPPLE EFFECT on Vote button ─── */
document.getElementById('voteBtn')?.addEventListener('click', function (e) {
  const btn  = this;
  const r    = document.createElement('span');
  r.className = 'btn-ripple';
  const rect = btn.getBoundingClientRect();
  r.style.left = (e.clientX - rect.left - 5) + 'px';
  r.style.top  = (e.clientY - rect.top  - 5) + 'px';
  btn.appendChild(r);
  setTimeout(() => r.remove(), 700);
});

/* ─── TOAST NOTIFICATIONS ─── */
/**
 * @param {string} msg
 * @param {'success'|'error'|'info'} type
 */
function showToast(msg, type = 'success') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3300);
}

/* ─── WALLET UI HELPER ─── */
/**
 * Called by script.js after MetaMask connects.
 * @param {string} address - full wallet address
 */
function updateWalletUI(address) {
  const dot     = document.getElementById('walletDot');
  const addrEl  = document.getElementById('walletAddress');
  if (!dot || !addrEl) return;

  dot.classList.add('connected');
  addrEl.textContent = address.slice(0, 6) + '...' + address.slice(-4);
}

/* ─── VOTE BAR + STATS UPDATER ─── */
/**
 * Reads current vote counts from the DOM and updates:
 * - animated bar widths
 * - total votes stat
 * - leading candidate stat
 */
function updateBars() {
  const counts = [1, 2, 3, 4].map(i => {
    const el = document.getElementById('candidate' + i);
    return el ? (parseInt(el.textContent, 10) || 0) : 0;
  });

  const max   = Math.max(...counts, 1);
  const total = counts.reduce((a, b) => a + b, 0);

  // Update bars
  counts.forEach((c, i) => {
    const bar = document.getElementById('bar' + (i + 1));
    if (bar) bar.style.width = ((c / max) * 100) + '%';
  });

  // Total votes
  const totalEl = document.getElementById('totalVotes');
  if (totalEl) totalEl.textContent = total > 0 ? total : '—';

  // Leading candidate
  const maxIdx  = counts.indexOf(Math.max(...counts));
  const nameEl  = document.getElementById(String(maxIdx + 1));
  const leadEl  = document.getElementById('leadingCandidate');
  if (leadEl && nameEl && nameEl.textContent && nameEl.textContent !== '—') {
    leadEl.textContent = nameEl.textContent;
  }
}

/* Watch table for data changes (contract data loads async) */
const tbody = document.querySelector('tbody');
if (tbody) {
  new MutationObserver(() => setTimeout(updateBars, 120))
    .observe(tbody, { childList: true, subtree: true, characterData: true });
}