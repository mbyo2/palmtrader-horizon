import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import NavigationLinks from "@/components/Navigation/NavigationLinks";
import PalmcaciaLogo from "@/components/brand/PalmcaciaLogo";
import MobileNav from "@/components/Navigation/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import NotificationCenter from "@/components/Notifications/NotificationCenter";
import { ConnectionStatusIndicator } from "@/components/Trading/ConnectionStatusIndicator";
import { Menu, Star, Settings, LogOut, User, Wallet } from "lucide-react";

const Navbar = () => {
  const { user, session, signOut, accountDetails } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // NAVBAR-GATE FIX (2026-12-01): `useAuth` always exposes a user — the
  // real session user, or the synthetic demo user when there is no session
  // (demo backend, f5e9637) — so gating on `!!user` rendered the signed-in
  // shell (app nav, demo-user avatar "D") on the public landing. Gate on
  // the LIVE session instead, same as the landing gate in Index.tsx. The
  // signed-in shell appears only with a real session; visitors (and demo
  // explorers) get the public navbar.
  const isLoggedIn = !!session;

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Link to="/" className="flex-shrink-0 flex items-center space-x-2 sm:space-x-3">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-primary rounded-md flex items-center justify-center">
                <PalmcaciaLogo className="w-6 h-6 sm:w-8 sm:h-8 text-primary-foreground" />
              </div>
              <h1 className="text-lg sm:text-2xl font-bold text-foreground">Palm<span className="text-primary">Cacia</span></h1>
            </Link>
            
            {isLoggedIn && (
              <div className="hidden lg:block ml-8">
                <NavigationLinks onItemClick={() => {}} />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            {isLoggedIn ? (
              <>
                <div className="hidden sm:flex items-center gap-2">
                  <ConnectionStatusIndicator />
                  <ThemeToggle />
                  <NotificationCenter />
                  
                  <Button variant="ghost" size="sm" asChild className="hover:bg-accent">
                    <Link to="/watchlist">
                      <Star className="h-4 w-4 md:mr-2" />
                      <span className="hidden md:inline">Watchlist</span>
                    </Link>
                  </Button>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-8 w-8 sm:h-10 sm:w-10 rounded-full hover:ring-2 hover:ring-primary/20">
                      <Avatar className="h-8 w-8 sm:h-10 sm:w-10">
                        <AvatarImage src="/placeholder-avatar.jpg" alt="User" />
                        <AvatarFallback className="bg-primary text-primary-foreground font-semibold text-sm">
                          {accountDetails?.first_name?.[0] || user.email?.[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56 sm:w-64" align="end" forceMount>
                    <div className="flex items-center justify-start gap-3 p-3">
                      <div className="flex flex-col space-y-1 leading-none">
                        <p className="font-semibold text-sm">
                          {accountDetails?.first_name || "User"}
                        </p>
                        <p className="w-[180px] sm:w-[200px] truncate text-xs text-muted-foreground">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to="/portfolio" className="w-full flex items-center py-2">
                        <Wallet className="mr-3 h-4 w-4" />
                        Portfolio
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/account-settings" className="w-full flex items-center py-2">
                        <User className="mr-3 h-4 w-4" />
                        Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/settings" className="w-full flex items-center py-2">
                        <Settings className="mr-3 h-4 w-4" />
                        Settings
                      </Link>
                    </DropdownMenuItem>
                    <div className="sm:hidden">
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link to="/watchlist" className="w-full flex items-center py-2">
                          <Star className="mr-3 h-4 w-4" />
                          Watchlist
                        </Link>
                      </DropdownMenuItem>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => signOut()} className="text-loss focus:text-loss py-2">
                      <LogOut className="mr-3 h-4 w-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              // Public navbar (no live session): wordmark, Sign in, and the
              // single CTA only — no app nav, no avatar. ThemeToggle is
              // kept from sm up; at 390px it would crowd Sign in + CTA out.
              <div className="flex items-center gap-1 sm:gap-3">
                <div className="hidden sm:block">
                  <ThemeToggle />
                </div>
                <Button variant="ghost" size="sm" asChild className="hover:bg-accent">
                  <Link to="/auth">Sign In</Link>
                </Button>
                <Button size="sm" asChild className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-3 sm:px-4">
                  <Link to="/auth?mode=signup">Get Started</Link>
                </Button>
              </div>
            )}

            {isLoggedIn && (
              <div className="lg:hidden">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="hover:bg-accent ml-1"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <MobileNav 
        isOpen={mobileMenuOpen} 
        onClose={() => setMobileMenuOpen(false)} 
      />
    </nav>
  );
};

export default Navbar;
