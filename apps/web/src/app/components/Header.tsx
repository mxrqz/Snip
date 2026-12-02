'use client';

import { SnipLogoCompleta } from "./snip-logos";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router";
import { authClient } from "@/lib/auth-client";
import { toast } from "sonner";

export function Header() {
  const isSignedIn = !!authClient.useSession().data;
  const navigate = useNavigate();

  return (
    <header className="w-full border-b [border-image:linear-gradient(90deg,#fff0,#fff3_25%,#fff6_75%,#fff0)_1] flex py-4 sticky top-0 z-10 bg-background/30 backdrop-blur-sm px-5 sm:px-8 md:px-12 lg:px-16 xl:px-20 standalone:pt-16">
      <div className="flex items-center justify-between w-full max-w-7xl mx-auto">

        <div className="flex items-center">
          <SnipLogoCompleta className="fill-foreground h-8" />
        </div>

        <div className="flex items-center">
          {isSignedIn ? (
            <div className="flex gap-5">
              <Link to={"/dashboard"} >
                <Button className="bg-foreground text-background hover:text-background hover:bg-foreground">
                  Dashboard
                </Button>
              </Link>

              <Button
                variant="outline"
                onClick={async () => {
                  const { error } = await authClient.signOut();
                  if (error) return toast.error(error.message || "Não foi possível sair.");
                  navigate("/");
                }}
              >
                Sair
              </Button>
            </div>
          ) : (
            <Link to={"/login"}>
              <Button className="bg-foreground text-background hover:text-background hover:bg-foreground">
                Entrar
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}