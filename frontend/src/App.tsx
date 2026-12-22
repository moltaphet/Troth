import { useState } from "react";
import type { Wallet } from "./lib/genlayer";
import { CONTRACT, EXPLORER, NETWORK } from "./lib/genlayer";
import { short } from "./lib/format";
import { href, useRoute } from "./lib/route";
import Home from "./pages/Home";
import TrothPage from "./pages/TrothPage";
import NewTroth from "./pages/NewTroth";
import RecordPage from "./pages/RecordPage";

export default function App() {
  const route = useRoute();
  const [wallet, setWallet] = useState<Wallet | null>(null);

  return (
    <>
      <header className="top">
        <a className="wordmark" href={href.home}><span className="ring" aria-hidden="true" />Troth</a>
        <nav className="nav" aria-label="Main">
          <a href={href.home} aria-current={route.page === "home" ? "page" : undefined}>Promises</a>
          <a href={href.make} aria-current={route.page === "new" ? "page" : undefined}>Make a promise</a>
          {wallet
            ? <a className="net" href={href.record(wallet.address)}>{short(wallet.address)}</a>
            : <span className="net">GenLayer {NETWORK}</span>}
        </nav>
      </header>

      {route.page === "home" && <Home />}
      {route.page === "troth" && <TrothPage key={route.id} id={route.id} wallet={wallet} onWallet={setWallet} />}
      {route.page === "new" && <NewTroth wallet={wallet} onWallet={setWallet} />}
      {route.page === "record" && <RecordPage key={route.address} address={route.address} wallet={wallet} />}

      <footer className="foot">
        <p>
          Contract <a href={`${EXPLORER}/address/${CONTRACT}`} target="_blank" rel="noreferrer">{short(CONTRACT ?? "0x")}</a> on
          GenLayer {NETWORK}, GenVM v0.4. Test GEN only. Evidence is read by every validator from public GitHub releases, tags and feeds.{" "}
          <a href="https://github.com/moltaphet/Troth" target="_blank" rel="noreferrer">Source</a>
        </p>
      </footer>
    </>
  );
}
