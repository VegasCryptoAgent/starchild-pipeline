import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "STARCHILD — AI Music Pipeline",
  description: "Orchestrated AI tech stack for automated multi-genre music production at scale",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
