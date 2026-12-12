const paths = {
  focus:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4m13-3a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  arrow:'M5 19 19 5M6 5h13v13',
  compare:'M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4zm6 0h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4z',
  message:'M21 14a4 4 0 0 1-4 4H9l-6 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z',
  plus:'M5 12h14m-7-7v14', minus:'M5 12h14',
  reset:'M3 4v6h6M3.3 10A9 9 0 1 1 5 17',
  orbit:'M14 16a9.9 4.4 0 1 1 4.8-1M11 13l3 3-3 3M10 5.8c.4-2.2 1.1-3.8 2-3.8 1.6 0 3 4.5 3 10m-.4 6C14 20.4 13.1 22 12 22c-1.6 0-3-4.5-3-10',
  mouse:'M5.5 9a6.5 6.5 0 1 1 13 0v6a6.5 6.5 0 0 1-13 0ZM12 6v4',
  camera:'M2 8a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  rotate:'M12 17c-6 0-10-2.3-10-5s4-5 10-5 10 2.3 10 5c0 1.5-1.2 2.8-3.2 3.7M10 13l4 4-4 4',
  paint:'M21.2 12a9.2 9.2 0 1 0-18.4 0 9.2 9.2 0 1 0 18.4 0M12 2.8v18.4m0-13.6 3.7-3.7M12 12l6.6-6.6M12 16.4l8.3-8.3M12 20.8l9-9m-4 8 3-3',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  flag:'M5 21V4c5-5 9 5 15 0v11c-6 5-10-5-15 0',
  star:'m12 2.8 2.87 5.86 6.51.98-4.7 4.54 1.1 6.45L12 17.6l-5.78 3.03 1.1-6.45-4.7-4.54 6.51-.98z',
  close:'M6 6l12 12M6 18 18 6',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  like:'M7 10l4-5 1-3c2 0 3 1 3 3l-.5 4H20a2 2 0 0 1 1.9 2.6l-2.5 8A2 2 0 0 1 17.5 21H10l-3-1H3V10h4v10',
  change:'M7 14l4 5 1 3c2 0 3-1 3-3l-.5-4H20a2 2 0 0 0 1.9-2.6l-2.5-8A2 2 0 0 0 17.5 3H10L7 4H3v10h4V4',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  check:'M4 12l5 5L20 6',
  pause:'M8 5v14M16 5v14',
};
export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
