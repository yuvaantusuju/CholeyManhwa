import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="page-shell">
        <div className="footer-top">
          <h2 className="footer-title">Your next obsession<br />is <em>one chapter away.</em></h2>
          <Link href="/browse" className="button button-acid">Find a series <ArrowUpRight size={16} /></Link>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} CholeyManhwa · Reader-first, always</span>
          <div className="footer-links">
            <Link href="/library">My library</Link>
            <Link href="/#how-it-works">How it works</Link>
            <a href="https://github.com/yuvaantusuju/CholeyManhwa" target="_blank" rel="noreferrer">Backend source</a>
          </div>
          <span>No ads · No account · Respect creators</span>
        </div>
      </div>
    </footer>
  );
}
