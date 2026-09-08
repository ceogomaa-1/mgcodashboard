import type { Metadata } from "next";
import "./globals.css";
import "./client-workspace.css";

export const metadata: Metadata = {
  title: "MG&CO Dashboard",
  description: "MG&CO client and operations dashboard",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
