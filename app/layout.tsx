import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Trending Discounts | Agentic Deals',
  description: 'AI-ranked trending discounted products from top deal sources.'
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container">
            <h1>Trending Discounts</h1>
            <p className="subtitle">Best deals from the web, auto-curated</p>
          </div>
        </header>
        <main className="container">{children}</main>
        <footer className="site-footer">
          <div className="container">
            <span>? {new Date().getFullYear()} Agentic Deals</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
