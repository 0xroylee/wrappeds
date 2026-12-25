import { BRAND } from '../src/config/brand';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6">
      <p className="font-display text-6xl">404</p>
      <p>找不到這個頁面</p>
      <a className="underline" href="/">
        回到 {BRAND}
      </a>
    </main>
  );
}
