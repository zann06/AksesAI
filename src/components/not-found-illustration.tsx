/**
 * Ilustrasi halaman 404: kartu entri kosong yang sedang diperiksa kaca pembesar.
 *
 * Kenapa SVG inline, bukan berkas gambar atau animasi pihak ketiga:
 *  - CSP situs membatasi `script-src` ke `'self'`. Animasi berbasis JS dari CDN
 *    (Lottie, GSAP, dsb.) akan diblokir, jadi animasinya dibuat CSS murni.
 *  - SVG inline tidak menambah request jaringan sama sekali, sehingga halaman
 *    404 tetap ringan - penting karena halaman ini justru sering muncul untuk
 *    URL sampah yang dirayapi bot.
 *  - `img-src` di CSP hanya mengizinkan `'self'` + avatar GitHub, jadi gambar
 *    eksternal pun tidak akan tampil.
 *
 * Warna memakai variabel tema (`var(--color-*)`) sehingga ilustrasi otomatis
 * ikut palet forest/sand dan tidak perlu diubah saat tema disesuaikan.
 *
 * Animasi dimatikan otomatis oleh blok `prefers-reduced-motion` di globals.css.
 */
export function NotFoundIllustration() {
  return (
    <svg
      viewBox="0 0 240 200"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      className="h-auto w-[210px] sm:w-[248px]"
    >
      {/* Latar lembut: dua bidang membulat agar tidak terasa "datar". */}
      <ellipse cx="118" cy="102" rx="94" ry="70" fill="var(--color-primary-soft)" opacity="0.8" />
      <ellipse cx="150" cy="84" rx="58" ry="46" fill="var(--color-accent-soft)" opacity="0.6" />

      {/* Orbit putus-putus yang bergerak - kesan pencarian berjalan terus. */}
      <ellipse
        cx="112"
        cy="102"
        rx="86"
        ry="64"
        fill="none"
        stroke="var(--color-border-strong)"
        strokeWidth="1.5"
        opacity="0.75"
        className="art-dash"
      />

      {/* Kartu entri yang dicari, sedikit miring & mengambang. */}
      <g transform="rotate(-4 104 98)">
        <g className="art-float">
          <rect
            x="52"
            y="44"
            width="104"
            height="108"
            rx="16"
            fill="var(--color-surface-raised)"
            stroke="var(--color-border-strong)"
            strokeWidth="1.5"
          />
          {/* Label kategori */}
          <rect x="68" y="60" width="34" height="6" rx="3" fill="var(--color-primary)" opacity="0.85" />
          {/* Judul & ringkasan */}
          <rect
            x="68"
            y="76"
            width="64"
            height="7"
            rx="3.5"
            fill="var(--color-muted-foreground)"
            opacity="0.3"
          />
          <rect
            x="68"
            y="91"
            width="44"
            height="7"
            rx="3.5"
            fill="var(--color-muted-foreground)"
            opacity="0.18"
          />
          {/* Isi yang hilang: kotak bergaris putus-putus */}
          <rect
            x="68"
            y="112"
            width="72"
            height="26"
            rx="8"
            fill="none"
            stroke="var(--color-border-strong)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle cx="80" cy="120" r="2.5" fill="var(--color-border-strong)" />
          <path
            d="M77 132l7-8 5 5 4-4 6 7"
            fill="none"
            stroke="var(--color-border-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>

      {/* Kaca pembesar + cincin gelombang. */}
      <circle
        cx="168"
        cy="136"
        r="27"
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="2"
        className="art-ping"
        style={{ transformOrigin: "168px 136px" }}
      />
      <line
        x1="188"
        y1="156"
        x2="206"
        y2="174"
        stroke="var(--color-primary)"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle
        cx="168"
        cy="136"
        r="27"
        fill="var(--color-background)"
        fillOpacity="0.88"
        stroke="var(--color-primary)"
        strokeWidth="5"
      />
      {/* Fragmen teks yang "diperbesar" di dalam lensa. */}
      <rect x="155" y="127" width="26" height="4" rx="2" fill="var(--color-primary)" opacity="0.4" />
      <rect x="155" y="136" width="18" height="4" rx="2" fill="var(--color-primary)" opacity="0.28" />
      <rect x="155" y="145" width="22" height="4" rx="2" fill="var(--color-primary)" opacity="0.18" />

      {/* Kilau dekoratif. */}
      <path
        d="M196 49c0 7-3 10-10 10 7 0 10 3 10 10 0-7 3-10 10-10-7 0-10-3-10-10Z"
        fill="var(--color-accent)"
        className="art-twinkle"
      />
      <path
        d="M44 132c0 5-2 7-7 7 5 0 7 2 7 7 0-5 2-7 7-7-5 0-7-2-7-7Z"
        fill="var(--color-warm)"
        className="art-twinkle-slow"
      />
      <path
        d="M62 26c0 4-1.5 5.5-5.5 5.5 4 0 5.5 1.5 5.5 5.5 0-4 1.5-5.5 5.5-5.5-4 0-5.5-1.5-5.5-5.5Z"
        fill="var(--color-primary)"
        className="art-twinkle-slow"
      />
      <circle cx="34" cy="92" r="3" fill="var(--color-primary)" opacity="0.35" />
      <circle cx="212" cy="106" r="2.5" fill="var(--color-accent)" opacity="0.4" />
    </svg>
  );
}
