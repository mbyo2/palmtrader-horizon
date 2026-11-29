import { Link } from "react-router";

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex flex-col items-center justify-between gap-4 py-6 md:h-24 md:flex-row md:py-0 px-4">
        <div className="flex flex-col items-center gap-2 md:gap-4 md:flex-row md:px-0">
          <p className="text-center text-xs sm:text-sm leading-loose text-muted-foreground md:text-left">
            © {currentYear} PalmCacia. All rights reserved.
          </p>
        </div>
        <div className="flex flex-col md:flex-row items-center gap-3 md:gap-4">
          <nav className="flex flex-wrap justify-center gap-2 sm:gap-4 text-xs sm:text-sm text-muted-foreground">
            <Link to="/markets" className="hover:text-primary transition-colors whitespace-nowrap">
              Markets
            </Link>
            <Link to="/portfolio" className="hover:text-primary transition-colors whitespace-nowrap">
              Portfolio
            </Link>
            <Link to="/watchlist" className="hover:text-primary transition-colors whitespace-nowrap">
              Watchlist
            </Link>
            <Link to="/about" className="hover:text-primary transition-colors whitespace-nowrap">
              About
            </Link>
            <Link to="/contact" className="hover:text-primary transition-colors whitespace-nowrap">
              Contact
            </Link>
            <Link to="/terms" className="hover:text-primary transition-colors whitespace-nowrap">
              Terms
            </Link>
            <Link to="/cookies" className="hover:text-primary transition-colors whitespace-nowrap">
              Cookies
            </Link>
            <Link to="/privacy" className="hover:text-primary transition-colors whitespace-nowrap">
              Privacy
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
