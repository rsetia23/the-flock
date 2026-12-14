import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "The Flock: a daily game where you guess what everyone else guesses";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#23301F";

/** Link preview card: title and pitch on the left, a little flock on a hill on the right. */
export default async function OpengraphImage() {
  const [svg, bold, semibold] = await Promise.all([
    readFile(join(process.cwd(), "app/icon.svg"), "utf8"),
    readFile(join(process.cwd(), "assets/fonts/Fredoka-700.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Fredoka-600.ttf")),
  ]);
  const sheep = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const flock = [
    { left: 800, top: 305, size: 200 },
    { left: 1010, top: 336, size: 160 },
    { left: 670, top: 392, size: 140 },
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#FFF1D6", fontFamily: "Fredoka", color: INK }}>
        <div style={{ position: "absolute", left: 1040, top: 70, width: 90, height: 90, borderRadius: 45, background: "#F2C230", border: `5px solid ${INK}` }} />
        <div style={{ position: "absolute", left: 560, top: 470, width: 900, height: 420, borderRadius: 450, background: "#6DB54F", border: `6px solid ${INK}` }} />
        {flock.map((s) => (
          <img key={s.left} src={sheep} width={s.size} height={s.size} alt="" style={{ position: "absolute", left: s.left, top: s.top }} />
        ))}
        <div style={{ display: "flex", flexDirection: "column", padding: "84px 0 0 80px", width: 780 }}>
          <div style={{ fontSize: 112, fontWeight: 700, lineHeight: 1 }}>The Flock</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 28, fontSize: 42, fontWeight: 600, lineHeight: 1.25 }}>
            <div>Don&apos;t guess the answer.</div>
            <div>Guess what everyone else guesses.</div>
          </div>
          <div style={{ display: "flex", marginTop: 40 }}>
            <div style={{ fontSize: 34, fontWeight: 600, background: "#FF8A3D", border: `5px solid ${INK}`, borderRadius: 999, padding: "10px 30px", boxShadow: `0 6px 0 ${INK}` }}>
              5 questions a day
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Fredoka", data: bold, weight: 700, style: "normal" },
        { name: "Fredoka", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
