import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ExecutionOS",
  description: "Outcome-first task execution",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
