// Hash routes, so the app works on any static host with no rewrites.
//   #/              home: the feed of troths
//   #/troth/3       one troth
//   #/new           make a troth
//   #/record/0x…    an address's track record

import { useEffect, useState } from "react";

export type Route = { page: "home" } | { page: "troth"; id: number } | { page: "new" } | { page: "record"; address: string };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  const t = path.match(/^\/troth\/(\d+)$/);
  if (t) return { page: "troth", id: Number(t[1]) };
  const r = path.match(/^\/record\/(0x[0-9a-fA-F]{40})$/);
  if (r) return { page: "record", address: r[1].toLowerCase() };
  if (path === "/new") return { page: "new" };
  return { page: "home" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => { setRoute(parse(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const href = {
  home: "#/",
  troth: (id: number) => `#/troth/${id}`,
  make: "#/new",
  record: (a: string) => `#/record/${a.toLowerCase()}`,
};
