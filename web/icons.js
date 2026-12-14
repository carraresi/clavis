const paths = {
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  go: '<path d="m9 6 6 6-6 6"/>',
  moon: '<path d="M20.5 13.4A9 9 0 0 1 10.6 3.5a9 9 0 1 0 9.9 9.9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  key: '<circle cx="7" cy="15" r="5"/><path d="m10.5 11.5 9-9 2 2-2 2 1.5 1.5-3 3-1.5-1.5-3.5 3.5"/><circle cx="5.6" cy="16.5" r=".65"/>',
  shield: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z"/><path d="m8 12 3 3 5-6"/>',
  btc: '<g transform="rotate(13,12,12)"><path d="M6 5h8a3.4 3.4 0 1 1 0 6.8H8m0 0h7a3.6 3.6 0 1 1 0 7.2H6m2-14v14m2.5-17v3m3.3-3v3m-3.3 14v3m3.3-3v3" stroke-width="2.2"/></g>',
  usdt: '<path d="M17 7c-1-3-10-3-10 1 0 5 10 2 10 7.5 0 4.5-9 4.5-11 1M12 2v20" stroke-width="2.25"/>',
  xaut: '<path d="M2 17 6 9h8l-3.5 8H2Zm8.5 0 4 3H6l-4-3m12-8 7 4-3.5 7h-3M6 9l5-4h5l5 8"/>',
  wave: '<path d="M2 9c4 0 5-6 10-1s6 2 10-1M2 14c4 0 5-6 10-1s6 2 10-1M2 19c4 0 5-6 10-1s6 2 10-1"/>',
  peak: '<path d="M1 19 9 5l4 7 3-5 7 12zM6 10l3 2 2-3m-2 10 4-7"/>',
  mail: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
  card: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M6 9h6m-6 5h8"/>',
  help: '<path d="M3 16v-5a9 9 0 1 1 18 0v5a4 4 0 0 1-4 4h-4M3 12h4v5H3m18-5h-4v5h4"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
};

export function icon(name, size = 20) {
  return `<svg class="glyph-${name}" width="${size}" height="${size}" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
