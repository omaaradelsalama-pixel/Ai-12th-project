import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { authApi } from "./lib/api";

type Suit = "♥" | "♦" | "♣" | "♠";
type Card = { id: string; rank: string; suit: Suit };
type User = { id: string; email: string; role: string };
type Screen = "home" | "game" | "rules" | "scores";
const RANKS = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const SUITS: Suit[] = ["♥","♦","♣","♠"];
const makeDeck = (): Card[] => RANKS.flatMap(rank => SUITS.map(suit => ({ id: rank+suit, rank, suit }))).sort(() => Math.random() - .5);
const isRed = (suit: Suit) => suit === "♥" || suit === "♦";

export default function App() {
  const [user,setUser] = useState<User|null>(null);
  const [authMode,setAuthMode] = useState<"login"|"register">("login");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [screen,setScreen] = useState<Screen>("home");
  const [hand,setHand] = useState<Card[]>([]);
  const [bot,setBot] = useState<Card[]>([]);
  const [deck,setDeck] = useState<Card[]>([]);
  const [sets,setSets] = useState<string[]>([]);
  const [botSets,setBotSets] = useState<string[]>([]);
  const [selected,setSelected] = useState("");
  const [turn,setTurn] = useState<"you"|"bot">("you");
  const [lastMessage,setLastMessage] = useState("Welcome aboard! Start a game to deal the cards.");
  const [games,setGames] = useState(0);
  const [wins,setWins] = useState(0);
  const [gameOver,setGameOver] = useState(false);

  useEffect(() => { authApi.me().then((r:any) => setUser(r.user)).catch(() => {}); }, []);
  const handRanks = useMemo(() => [...new Set(hand.map(c=>c.rank))], [hand]);
  const totalSets = sets.length + botSets.length;

  async function submitAuth(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice("");
    try {
      const result:any = authMode === "register" ? await authApi.register(email,password) : await authApi.login(email,password);
      if (authMode === "register") {
        setNotice("Account created! Please sign in with your new account.");
        setAuthMode("login");
      } else {
        const me:any = await authApi.me(); setUser(me.user); setPassword(""); setNotice("Welcome back, captain!");
      }
    } catch (err) { setNotice(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setBusy(false); }
  }
  async function logout() { try { await authApi.logout(); } finally { setUser(null); setNotice("You have signed out."); } }

  function startGame() {
    const cards = makeDeck();
    setHand(cards.slice(0,7)); setBot(cards.slice(7,14)); setDeck(cards.slice(14));
    setSets([]); setBotSets([]); setSelected(""); setTurn("you"); setGameOver(false);
    setLastMessage("Cards dealt! Choose a rank in your hand and ask Finley Bot.");
    setGames(v=>v+1); setScreen("game");
  }
  function collect(handCards:Card[], rank:string) {
    const matching = handCards.filter(c=>c.rank===rank);
    if (matching.length===4) return { cards:handCards.filter(c=>c.rank!==rank), complete:true };
    return { cards:handCards, complete:false };
  }
  function checkSets(cards:Card[], owner:"you"|"bot") {
    let next=cards; const found:string[]=[];
    for (const rank of RANKS) { const result=collect(next,rank); if(result.complete){next=result.cards;found.push(rank);} }
    if(found.length) {
      if(owner==="you") setSets(v=>[...v,...found]); else setBotSets(v=>[...v,...found]);
    }
    return next;
  }
  function drawFor(owner:"you"|"bot") {
    if(!deck.length) return { card:null, rest:deck };
    const [card,...rest]=deck;
    if(owner==="you") { setHand(v=>checkSets([...v,card],"you")); }
    else { setBot(v=>checkSets([...v,card],"bot")); }
    return {card,rest};
  }
  function ask() {
    if(!selected || turn!=="you" || gameOver) return;
    if(!hand.some(c=>c.rank===selected)) { setNotice("Choose a rank already in your hand."); return; }
    const matches=bot.filter(c=>c.rank===selected);
    if(matches.length) {
      setBot(v=>v.filter(c=>c.rank!==selected));
      setHand(v=>checkSets([...v,...matches],"you"));
      setLastMessage(`Finley had ${matches.length} ${selected}(s)! You collected them.`);
      setSelected("");
      if(bot.length===matches.length) { finishTurn(); return; }
      checkEnd();
    } else {
      const result=drawFor("you"); setDeck(result.rest);
      setLastMessage(result.card ? `Go Fish! You drew ${result.card.rank}${result.card.suit}.` : "The ocean deck is empty.");
      if(result.card?.rank===selected) { setTurn("you"); setLastMessage("Lucky draw! You drew the rank you asked for — go again."); return; }
      setTurn("bot");
      window.setTimeout(botTurn,650);
    }
  }
  function finishTurn(){ setTurn("bot"); window.setTimeout(botTurn,650); }
  function checkEnd() {
    if(hand.length===0 || bot.length===0 || deck.length===0) {
      if(deck.length===0 && hand.length===0 && bot.length===0) endGame();
    }
  }
  function endGame() {
    const won=sets.length>botSets.length;
    if(won) setWins(v=>v+1);
    setGameOver(true); setLastMessage(won?"You win! The sea is yours!":"Game over! Finley had a great round.");
  }
  function botTurn() {
    setBot(currentBot=>{
      if(!currentBot.length) { setGameOver(true); setLastMessage("Game over!"); return currentBot; }
      const rank=currentBot[Math.floor(Math.random()*currentBot.length)].rank;
      const matches=hand.filter(c=>c.rank===rank);
      if(matches.length) {
        setHand(v=>v.filter(c=>c.rank!==rank));
        const next=checkSets([...currentBot,...matches],"bot");
        setLastMessage(`Finley asked for ${rank}s and collected ${matches.length} card(s).`);
        setTurn("you");
        return next;
      }
      const [card,...rest]=deck;
      if(card) {
        setDeck(rest); const next=checkSets([...currentBot,card],"bot");
        setLastMessage(`Finley went fishing and drew a card.`);
        setTurn("you"); return next;
      }
      setTurn("you"); setGameOver(true); setLastMessage("The deck is empty. Game over!");
      return currentBot;
    });
  }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={()=>setScreen("home")}><span className="brand-fish">🐠</span><span><b>GO FISH</b><small>DEEP SEA EDITION</small></span></button>
      <nav>{(["home","game","scores","rules"] as Screen[]).map(item=><button key={item} className={screen===item?"nav-active":""} onClick={()=>setScreen(item)}>{item==="home"?"⌂ Home":item==="game"?"♧ Play":item==="scores"?"✦ Scores":"▤ Rules"}</button>)}</nav>
      <div className="account">{user ? <><span className="avatar">{user.email.slice(0,1).toUpperCase()}</span><span className="account-email">{user.email}</span><button className="ghost small" onClick={logout}>Sign out</button></> : <button className="ghost small" onClick={()=>document.getElementById("auth-card")?.scrollIntoView({behavior:"smooth"})}>Sign in</button>}</div>
    </header>

    <main>
      {screen==="home" && <section className="hero">
        <div className="hero-copy"><span className="eyebrow">DIVE INTO FUN</span><h1>Ready to<br/><em>Go Fish?</em></h1><p>A classic card game with a splash. Collect four-of-a-kind sets and outsmart Finley Bot!</p><div className="actions"><button className="primary" onClick={startGame}>▶ Start a game</button><button className="secondary" onClick={()=>setScreen("rules")}>How to play</button></div></div>
        <div className="hero-art"><div className="sun-glow"/><span className="bubble b1"/><span className="bubble b2"/><span className="bubble b3"/><div className="big-fish">🐠</div><div className="playing-cards"><span>A<small>♥</small></span><span>7<small>♣</small></span><span>K<small>♦</small></span></div><div className="sea-floor">〰　🪸　🌿　🪸</div></div>
      </section>}
      {screen==="home" && <section className="home-grid">
        <div className="stats"><article className="stat"><span>🎴</span><small>GAMES PLAYED</small><b>{games}</b><p>This visit</p></article><article className="stat"><span>⭐</span><small>SETS COLLECTED</small><b>{sets.length+botSets.length}</b><p>Four cards at a time</p></article><article className="stat"><span>🏆</span><small>WIN RATE</small><b>{games?Math.round(wins/games*100):0}%</b><p>Keep it going!</p></article></div>
        <aside className="auth-card" id="auth-card"><div className="section-kicker">CAPTAIN'S LOG</div><h2>{user?"Welcome aboard!":"Join the crew"}</h2>{user?<p className="muted">You're signed in as {user.email}. Your account is ready for the next voyage.</p>:<form onSubmit={submitAuth}><div className="auth-tabs"><button type="button" className={authMode==="login"?"chosen":""} onClick={()=>setAuthMode("login")}>Sign in</button><button type="button" className={authMode==="register"?"chosen":""} onClick={()=>setAuthMode("register")}>Create account</button></div><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="captain@example.com" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} placeholder="At least 8 characters" required/></label><button className="primary full" disabled={busy}>{busy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button></form>}{notice&&<p className="notice">{notice}</p>}</aside>
        <article className="quick-card"><div><span className="section-kicker">QUICK START</span><h2>One player + Finley Bot</h2><p>Seven cards each. Ask for ranks you hold, collect four of a kind, and win the ocean.</p><button className="primary" onClick={startGame}>Deal the cards →</button></div><div className="quick-fish">🐡</div></article>
      </section>}
      {screen==="game" && <section className="game-page">
        <div className="page-heading"><div><span className="section-kicker">THE DEEP BLUE TABLE</span><h1>Game table</h1><p>{gameOver?"Round complete":turn==="you"?"Your turn — choose a rank in your hand to ask for.":"Finley is thinking…"}</p></div><button className="secondary" onClick={startGame}>↻ New game</button></div>
        <div className="game-board"><div className="player-panel"><div className="player-heading"><span className="avatar">🧑‍✈️</span><div><b>You</b><small>{hand.length} cards in hand</small></div><span className="set-pill">{sets.length} sets</span></div><div className="hand">{hand.map(card=><button key={card.id} className={`playing-card ${isRed(card.suit)?"red":""} ${selected===card.rank?"selected":""}`} onClick={()=>setSelected(card.rank)}><b>{card.rank}</b><span>{card.suit}</span><small>{card.rank}{card.suit}</small></button>)}</div></div>
        <div className="opponent-panel"><div className="player-heading"><span className="avatar bot-avatar">🤖</span><div><b>Finley Bot</b><small>{bot.length} cards in hand</small></div><span className="set-pill">{botSets.length} sets</span></div><div className="back-cards">{Array.from({length:Math.min(bot.length,12)}).map((_,i)=><span key={i}>🐟</span>)}</div></div></div>
        <div className="controls"><div><span className="section-kicker">ASK FOR A CARD</span><h3>{selected? `Ask Finley for ${selected}s`:"Choose a rank from your hand"}</h3><p>Go Fish if Finley doesn't have that rank.</p></div><button className="primary" disabled={!selected||turn!=="you"||gameOver} onClick={ask}>Ask Finley Bot →</button></div>
        <div className="message">🌊 {lastMessage}</div><div className="deck-line"><span>🂠 {deck.length} cards left in the ocean deck</span><span>{sets.length} your sets · {botSets.length} Finley's sets</span></div>
        {gameOver&&<button className="primary" onClick={startGame}>Play again</button>}
      </section>}
      {screen==="rules" && <section className="content-card"><span className="section-kicker">THE CAPTAIN'S GUIDE</span><h1>How to play Go Fish</h1><ol><li>Each player starts with seven cards from a shuffled 52-card deck.</li><li>On your turn, ask Finley for a rank you already hold.</li><li>If Finley has cards of that rank, you receive all of them and keep your turn.</li><li>If not, go fish: draw one card from the deck.</li><li>Collect all four suits of a rank to complete a set.</li><li>When the deck and hands are exhausted, the player with the most sets wins.</li></ol><button className="primary" onClick={startGame}>Start playing →</button></section>}
      {screen==="scores" && <section className="content-card"><span className="section-kicker">TREASURE CHEST</span><h1>Scores & sets</h1><div className="score-row"><span>Your completed sets</span><b>{sets.length}</b></div><div className="score-row"><span>Finley's completed sets</span><b>{botSets.length}</b></div><p className="muted">Set history is shown for the current game session.</p><button className="primary" onClick={()=>setScreen("game")}>Back to game</button></section>}
    </main>
    <footer>🐚 Go Fish · Deep Sea Edition <span>Made for curious captains</span></footer>
  </div>;
}
