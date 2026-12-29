'use client';

// Screens navigate with go('<screen-id>'); in the app each screen is the page /<screen-id>.
let navigate: ((path: string) => void) | null = null;

export function setNavigator(fn: (path: string) => void): void {
  navigate = fn;
}

export function go(id: string): void {
  const path = `/${id}`;
  if (navigate) navigate(path);
  else window.location.assign(path);
}
