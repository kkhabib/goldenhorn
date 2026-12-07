// Small hand-made SVG icons for goods and people.
const svg = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

export const ICONS = {
  akce: svg('<circle cx="12" cy="12" r="9" fill="#e9c15a" stroke="#8a6420" stroke-width="1.6"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#a87a26" stroke-width="1.2"/><path d="M10 9.5c1.6-1 3.4-.4 3.6 1.2.2 1.6-2.2 2-2.2 3.3h2.4" fill="none" stroke="#7a5418" stroke-width="1.3" stroke-linecap="round"/>'),
  wood: svg('<rect x="3" y="13" width="18" height="5" rx="2.5" fill="#9a6a3c"/><rect x="3" y="7" width="18" height="5" rx="2.5" fill="#b07c48"/><circle cx="20" cy="9.5" r="2.4" fill="#e2c08c" stroke="#7a5230"/><circle cx="20" cy="15.5" r="2.4" fill="#e2c08c" stroke="#7a5230"/>'),
  stone: svg('<path d="M3 17l3-8 6-3 7 3 2 8-8 3z" fill="#b9b2a4" stroke="#6f685c" stroke-width="1.2"/><path d="M6 9l6 3 7-3M12 12v8" stroke="#8e877a" fill="none"/>'),
  fish: svg('<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0z" fill="#6fa7c4" stroke="#2f5a70" stroke-width="1.2"/><path d="M18 12l4-4v8z" fill="#5a8fab" stroke="#2f5a70"/><circle cx="7.5" cy="11" r="1.1" fill="#1d2f3a"/>'),
  grain: svg('<path d="M12 22V8" stroke="#a5822c" stroke-width="1.5"/><g fill="#e0b451" stroke="#9c7624" stroke-width=".8"><ellipse cx="12" cy="5" rx="1.8" ry="3"/><ellipse cx="9" cy="9" rx="1.6" ry="2.8" transform="rotate(-30 9 9)"/><ellipse cx="15" cy="9" rx="1.6" ry="2.8" transform="rotate(30 15 9)"/><ellipse cx="9" cy="13.5" rx="1.6" ry="2.8" transform="rotate(-30 9 13.5)"/><ellipse cx="15" cy="13.5" rx="1.6" ry="2.8" transform="rotate(30 15 13.5)"/></g>'),
  flour: svg('<path d="M6 8c0-3 12-3 12 0l2 11c0 2-16 2-16 0z" fill="#efe6d2" stroke="#8d7e60" stroke-width="1.2"/><path d="M7 7.5c2-2 8-2 10 0" stroke="#8d7e60" fill="none"/><path d="M9 14h6" stroke="#c9b48a" stroke-width="1.5"/>'),
  bread: svg('<path d="M3 14c0-5 18-5 18 0 0 3-2 4-9 4s-9-1-9-4z" fill="#c98a3f" stroke="#7a4f1d" stroke-width="1.2"/><path d="M8 11l1 3M12 10.5v3.5M16 11l-1 3" stroke="#f0c98a" stroke-width="1.4" stroke-linecap="round"/>'),
  wool: svg('<circle cx="12" cy="12" r="8" fill="#ebe3d3" stroke="#8d8270" stroke-width="1.2"/><path d="M5 10c4 2 10 2 14 0M5 14c4 2 10 2 14 0M9 5c2 4 2 10 0 14" stroke="#b9ae98" fill="none"/>'),
  cloth: svg('<path d="M4 6h13l3 3v9H7l-3-3z" fill="#b8333a" stroke="#6d1a20" stroke-width="1.2"/><path d="M4 6l3 3h13M7 9v9" stroke="#6d1a20" fill="none"/><path d="M10 12l2 2 2-2 2 2" stroke="#e8b850" fill="none" stroke-width="1.1"/>'),
  olives: svg('<path d="M4 18C8 10 14 6 20 4" stroke="#5c4a2a" stroke-width="1.4" fill="none"/><ellipse cx="9" cy="16" rx="2.5" ry="3.3" fill="#5f6d2a" stroke="#38401a"/><ellipse cx="14" cy="11" rx="2.5" ry="3.3" fill="#7b8a3a" stroke="#38401a"/><path d="M16 7c2-2 4-2 5 0-2 1-4 1-5 0z" fill="#7f9a4a"/>'),
  soap: svg('<rect x="4" y="8" width="16" height="10" rx="2" fill="#d9d48f" stroke="#8a8540" stroke-width="1.2"/><path d="M8 13h8" stroke="#a9a35a"/><circle cx="17" cy="6" r="1.6" fill="#e9f3f6" stroke="#9ab"/><circle cx="20" cy="4" r="1" fill="#e9f3f6" stroke="#9ab"/>'),
  beans: svg('<ellipse cx="9" cy="12" rx="4" ry="5.5" fill="#6b3f22" stroke="#3a2010" transform="rotate(-20 9 12)"/><ellipse cx="15.5" cy="12" rx="4" ry="5.5" fill="#7e4b29" stroke="#3a2010" transform="rotate(20 15.5 12)"/><path d="M8 7c1 3 1 7 2 10M16.5 7c-1 3-1 7-2 10" stroke="#2a160a" fill="none"/>'),
  coffee: svg('<path d="M5 9h11v5a5 5 0 0 1-11 0z" fill="#e8d8b8" stroke="#6b4a2a" stroke-width="1.2"/><path d="M16 10h2a2 2 0 0 1 0 4h-2" fill="none" stroke="#6b4a2a" stroke-width="1.2"/><ellipse cx="10.5" cy="9.3" rx="5" ry="1" fill="#4a2a17"/><path d="M9 3c-1 2 1 2 0 4M12 3c-1 2 1 2 0 4" stroke="#b9ab98" fill="none" stroke-linecap="round"/>'),
  reaya: svg('<circle cx="12" cy="7" r="3.5" fill="#d9b48a"/><path d="M8.3 6.2c0-3 7.4-3 7.4 0z" fill="#efe6d4"/><path d="M5 21c0-6 3-9 7-9s7 3 7 9z" fill="#8a9b6a" stroke="#4d5a36"/>'),
  esnaf: svg('<circle cx="12" cy="8" r="3.5" fill="#d9b48a"/><path d="M8 6.5c0-4.5 8-4.5 8 0z" fill="#b8333a"/><path d="M5 21c0-6 3-9 7-9s7 3 7 9z" fill="#2f6f8f" stroke="#1a3f52"/>'),
  tuccar: svg('<circle cx="12" cy="9" r="3.5" fill="#d9b48a"/><path d="M7.4 7.6c-.5-6 9.7-6 9.2 0z" fill="#f4efe4" stroke="#b9ab98"/><path d="M5 21c0-6 3-9 7-9s7 3 7 9z" fill="#7a2e44" stroke="#4a1626"/><path d="M12 12v9" stroke="#e8b850" stroke-width="1.4"/>'),
  happy: svg('<circle cx="12" cy="12" r="9" fill="#e9c15a"/><circle cx="9" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/><path d="M8 14c2 3 6 3 8 0" stroke="#000" fill="none" stroke-width="1.4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2" fill="#c9b48a"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="#c9b48a" stroke-width="2.2" fill="none"/>'),
  rotate: svg('<path d="M19 12a7 7 0 1 1-2.1-5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M18 3v5h-5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  hammer: svg('<path d="M14 4l6 6-2 2-6-6z" fill="currentColor"/><path d="M13 7L4 16l3 3 9-9" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>'),
  scroll: svg('<path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#efe3c4" stroke="#8a6a3a"/><path d="M9 8h7M9 11h7M9 14h5" stroke="#8a6a3a"/>'),
  flag: svg('<path d="M6 21V4" stroke="currentColor" stroke-width="2"/><path d="M6 4h12l-2 4 2 4H6z" fill="#b8333a"/><path d="M11.5 6.2a2 2 0 1 0 0 3.6 1.6 1.6 0 1 1 0-3.6z" fill="#fff"/>'),
};
