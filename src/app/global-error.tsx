"use client";

/**
 * Root error boundary. Next renders this instead of the root layout, so the
 * document, theme and fonts have to be restated inline (globals.css is not
 * applied here).
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7f7f5",
          color: "#1a1a17",
          fontFamily: "system-ui, sans-serif",
          fontSize: 14,
          lineHeight: "20px",
        }}
      >
        <title>Aplikasi gagal dimuat · Toko Pintar</title>
        <main style={{ maxWidth: 360, padding: 32, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, lineHeight: "26px", margin: "0 0 8px" }}>
            Aplikasi gagal dimuat
          </h1>
          <p style={{ margin: "0 0 16px", color: "#6b6b63" }}>
            Muat ulang halaman. Bila kendala berlanjut, periksa koneksi database lalu coba lagi.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              height: 40,
              padding: "0 16px",
              borderRadius: 6,
              border: "1px solid #4338ca",
              background: "#4338ca",
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
