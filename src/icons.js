const paths = {
  moon: '<path d="M21 14a9.2 9.2 0 0 1-11-11A9.3 9.3 0 1 0 21 14Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M9 15h6"/>',
  photo:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 5-5 3 3 5-6 4 5"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  download:
    '<path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M12 3v12m-5-5 5 5 5-5"/>',

  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.2 2.3Q12 12.3 12 13.4M12 16.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  camera:
    '<path d="M5 6.5h2l2-3h6l2 3h2a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3Z"/><circle cx="12" cy="13" r="4"/>',
  upload:
    '<path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V3m-5 5 5-5 5 5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v1"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  check: '<circle cx="12" cy="12" r="9.5"/><path d="m8 12 3 3 5-6"/>',
  trophy:
    '<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5m-5 3v4m-5 2h10m-8 0 1-2h4l1 2"/>',
  refresh:
    '<path d="M20.5 10a8.5 8.5 0 0 0-15-3L3 10m0-5v5h5m-4.5 4a8.5 8.5 0 0 0 15 3l2.5-3m0 5v-5h-5"/>',
  external:
    '<path d="M13 4h7v7m0-7L10 14M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  close: '<path d="m6 6 12 12m-12 0L18 6"/>',
}
export const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  '</svg>'
document
  .querySelectorAll('i[data-icon]')
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)))
