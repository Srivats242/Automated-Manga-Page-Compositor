import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Manga Compositor",
  description: "Design manga pages, arrange panels, letter dialogue and export print-ready artwork.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
