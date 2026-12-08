import { useCallback, useEffect, useRef, useState } from "react";
import { pieceCount, type RelicDef } from "../../shared/relic";
import { HEROES } from "../data/heroes";
import { generateDungeon } from "../game/dungeon/DungeonGenerator";
import { DAILY_GUARDS, guardsForPiece, pieceHealth } from "../../shared/economy";
import { EventBus, type GameEvents, type HeroStatus } from "../game/EventBus";
import { setPieceCanvases } from "../game/pieceTextures";
import { completionBonus, levelInfo, XP_REWARDS } from "../game/systems/ScoringSystem";
import { pieceCanvases, renderPicture, slicePieces, type Piece } from "../relic/slice";
import { createRun, nextPiece } from "../services/gameProgress";
import { buy, enterHunt, loadHunt, markStarted, progressOf, reportDeath, reportPiece } from "../services/hunts";
import { clearProfile, createDefaultProfile, loadProfile, saveProfile } from "../services/profileStorage";
import type { Dungeon, MessageTone, PlayerProfile, RunState, RunSummary } from "../types/game";

export interface LogMessage {
  id: number;
  text: string;
  tone: MessageTone;
  at: number;
}

export interface XpPopup {
  id: number;
  amount: number;
  label: string;
}

/** The Relic being hunted: its definition, picture and jigsaw pieces. */
export interface Hunt {
  relic: RelicDef;
  /** The whole picture as a data URL (for the SVG puzzle). */
  picture: string;
  pieces: Piece[];
}

/** The Relic modal: open, and which piece (if any) just arrived and should fly into place. */
export interface ShardView {
  justFound: number | null;
}

/** The hunter fell: what it cost them. */
export interface Fallen {
  lostWager: number;
  to: string | null;
  piecesLost: number;
}

let nextId = 1;

/** Owns application-level game state and translates Phaser events into progression. */
export function useGameSession() {
  const [profile, setProfileState] = useState<PlayerProfile>(loadProfile);
  const [dungeon, setDungeon] = useState<Dungeon | null>(null);
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [run, setRunState] = useState<RunState | null>(null);
  const [status, setStatus] = useState<HeroStatus | null>(null);
  const [fallen, setFallen] = useState<Fallen | null>(null);
  const [messages, setMessages] = useState<LogMessage[]>([]);
  const [popups, setPopups] = useState<XpPopup[]>([]);
  const [focus, setFocus] = useState<GameEvents["focus:changed"]>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [shardView, setShardView] = useState<ShardView | null>(null);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  /** The shard the Relic sense is currently drawn to (the nearest one by walking distance). */
  const [sensed, setSensed] = useState<number | null>(null);

  // Refs mirror state so event handlers can make synchronous decisions without stale closures.
  const profileRef = useRef(profile);
  const runRef = useRef(run);
  const dungeonRef = useRef(dungeon);
  const huntRef = useRef(hunt);
  useEffect(() => {
    dungeonRef.current = dungeon;
  }, [dungeon]);

  const setProfile = useCallback((fn: (p: PlayerProfile) => PlayerProfile) => {
    profileRef.current = fn(profileRef.current);
    setProfileState(profileRef.current);
  }, []);
  const setRun = useCallback((fn: (r: RunState) => RunState) => {
    if (!runRef.current) return;
    runRef.current = fn(runRef.current);
    setRunState(runRef.current);
  }, []);

  useEffect(() => saveProfile(profile), [profile]);

  const log = useCallback((text: string, tone: MessageTone = "info") => {
    setMessages(m => [{ id: nextId++, text, tone, at: Date.now() }, ...m].slice(0, 40));
  }, []);

  const awardXp = useCallback(
    (amount: number, label: string) => {
      if (amount <= 0) return;
      const before = levelInfo(profileRef.current.totalXp).level;
      setProfile(p => ({ ...p, totalXp: p.totalXp + amount }));
      setRun(r => ({ ...r, xpEarned: r.xpEarned + amount }));
      const after = levelInfo(profileRef.current.totalXp).level;
      const id = nextId++;
      setPopups(p => [...p, { id, amount, label }]);
      setTimeout(() => setPopups(p => p.filter(x => x.id !== id)), 1900);
      if (after > before) {
        setLevelUp(after);
        log(`✦ Level up! You are now a level ${after} ${levelInfo(profileRef.current.totalXp).title}.`, "success");
        setTimeout(() => setLevelUp(l => (l === after ? null : l)), 3200);
      }
    },
    [log, setProfile, setRun],
  );

  /** The last piece is in: the Relic is whole. */
  const complete = useCallback(
    (lastIndex: number) => {
      const d = dungeonRef.current;
      const r = runRef.current;
      const h = huntRef.current;
      if (!d || !r || !h || r.completedAt) return;
      const now = Date.now();
      const timeMs = now - r.startedAt;
      const levelBefore = levelInfo(profileRef.current.totalXp).level;
      const bonus = completionBonus(r, timeMs);
      setRun(run => ({ ...run, completedAt: now }));
      for (const b of bonus) awardXp(b.xp, b.label);
      const holder = d.objects.find(o => o.pieceIndex === lastIndex)?.kind ?? "chest";
      const def = h.relic;
      setProfile(p => ({
        ...p,
        dungeonsCompleted: p.dungeonsCompleted + 1,
        bestTimeMs: p.bestTimeMs === null ? timeMs : Math.min(p.bestTimeMs, timeMs),
        collection: [
          ...p.collection,
          {
            seed: d.seed,
            vesselKind: holder === "shrine" ? "chest" : holder,
            collectedAt: now,
            timeMs,
            relicId: def.id,
            ...(def.emoji ? { emoji: def.emoji } : {}),
            title: def.title,
            ...(def.creator ? { creator: def.creator } : {}),
          },
        ],
      }));
      const levelAfter = levelInfo(profileRef.current.totalXp).level;
      const final = runRef.current!;
      setSummary({
        seed: d.seed,
        timeMs,
        piecesFound: final.found.length,
        pieceCount: d.pieces.length,
        spellsCast: final.spellsCast,
        failedCasts: final.failedCasts,
        bonus,
        totalRunXp: final.xpEarned,
        leveledTo: levelAfter > levelBefore ? levelAfter : null,
      });
      log(`🏆 The Relic is whole again — ${def.emoji ?? `“${def.title}”`} restored!`, "success");
    },
    [awardXp, log, setProfile, setRun],
  );

  // ── Phaser → React event handling ──
  useEffect(() => {
    const offs = [
      EventBus.on("scene:ready", () => {
        // A (re)mounted game asks for the current dungeon.
        if (dungeonRef.current) EventBus.emit("dungeon:load", dungeonRef.current);
      }),
      // The clock starts when the dungeon is actually on screen, not when it was generated.
      EventBus.on("dungeon:started", ({ seed }) => {
        if (huntRef.current && runRef.current?.seed === seed) markStarted(huntRef.current.relic);
        if (runRef.current?.seed === seed && !runRef.current.completedAt && runRef.current.spellsCast === 0) {
          setRun(r => ({ ...r, startedAt: Date.now() }));
        }
      }),
      EventBus.on("game:message", m => log(m.text, m.tone)),
      EventBus.on("sense:changed", ({ index }) => setSensed(index)),
      EventBus.on("focus:changed", f => setFocus(f)),
      EventBus.on("wand:blast", c => {
        setRun(r => ({ ...r, spellsCast: r.spellsCast + (c.hit ? 1 : 0), failedCasts: r.failedCasts + (c.hit ? 0 : 1) }));
        if (c.hit) setProfile(p => ({ ...p, spellsCast: p.spellsCast + 1 }));
      }),
      EventBus.on("hero:status", st => setStatus(st)),
      EventBus.on("player:died", () => {
        const h = huntRef.current;
        const r = runRef.current;
        if (!h || !r || r.completedAt) return;
        const piecesLost = r.found.length;
        setRun(run => ({ ...run, completedAt: Date.now() }));
        setShardView(null);
        void reportDeath(h.relic).then(res => setFallen({ ...res, piecesLost }));
      }),
      EventBus.on("puzzle:solved", ({ label }) => {
        setRun(r => ({ ...r, puzzlesSolved: r.puzzlesSolved + 1 }));
        setProfile(p => ({ ...p, puzzlesSolved: p.puzzlesSolved + 1 }));
        awardXp(XP_REWARDS.puzzle, label);
      }),
      EventBus.on("trap:triggered", () => setRun(r => ({ ...r, trapsTriggered: r.trapsTriggered + 1 }))),
      EventBus.on("piece:found", ({ index }) => {
        const d = dungeonRef.current;
        const r = runRef.current;
        const h = huntRef.current;
        if (!d || !r || !h || r.found.includes(index)) return;
        setRun(run => ({ ...run, found: [...run.found, index] }));
        setProfile(p => ({ ...p, cluesFound: p.cluesFound + 1 }));
        awardXp(XP_REWARDS.piece, "Relic shard recovered");
        void reportPiece(h.relic, index);
        const have = runRef.current!.found.length;
        const total = d.pieces.length;
        log(
          have === total
            ? `◈ The final shard! The Relic knits itself whole.`
            : `◈ Shard ${index + 1} recovered — ${have} of ${total}.`,
          "magic",
        );
        setShardView({ justFound: index });
        if (have === total) complete(index);
      }),
    ];
    return () => offs.forEach(off => off());
  }, [awardXp, complete, log, setProfile, setRun]);

  // ── Actions ──
  /** Prepare a Relic (picture, pieces) and conjure its castle, resuming any earlier progress. */
  const startHunt = useCallback(
    async (def: RelicDef) => {
      const full = await loadHunt(def);
      // Player Relics: the server holds the wager before the castle opens.
      const entry = await enterHunt(full);
      if (!entry.ok) throw new Error(entry.message);
      const canvas = await renderPicture(full);
      const pieces = slicePieces(full);
      setPieceCanvases(pieceCanvases(canvas, pieces));
      const next: Hunt = { relic: full, picture: canvas.toDataURL("image/png"), pieces };
      huntRef.current = next;
      setHunt(next);

      const found = progressOf(full).found;
      const n = pieceCount(full);
      const d = generateDungeon(full.seed, n);
      d.collected = found;
      d.pieceHp = Array.from({ length: n }, (_, i) => pieceHealth(full.seed, i));
      const guards = full.kind === "daily" ? DAILY_GUARDS : (full.guards ?? 0);
      d.guards = Array.from({ length: n }, (_, i) => guardsForPiece(guards, n, i));
      const r = createRun(d.seed, found);
      runRef.current = r;
      setRunState(r);
      setDungeon(d);
      dungeonRef.current = d;
      setSummary(null);
      setFallen(null);
      setShardView(null);
      setFocus(null);
      setSensed(null);
      setMessages([]);
      // After the castle's entrance message, so the toast isn't immediately replaced.
      if (entry.wager > 0)
        setTimeout(
          () => log(`⚠ You wagered ${entry.wager} XP. Restore it first to win the bounty — fall, and u/${full.creator ?? "the hider"} takes your wager.`, "warn"),
          2600,
        );
      setProfile(p => ({ ...p, dungeonsStarted: p.dungeonsStarted + 1 }));
      EventBus.emit("dungeon:load", d);
    },
    [log, setProfile],
  );

  /** Pay XP to refill the wand mid-hunt. */
  const recharge = useCallback(async () => {
    const res = await buy({ item: "recharge" });
    if (res.ok) EventBus.emit("cmd:recharge");
    else log(res.message, "warn");
  }, [log]);

  const cycleAvatar = useCallback(
    (step = 1) => setProfile(p => ({ ...p, avatar: (p.avatar + step + HEROES.length) % HEROES.length })),
    [setProfile],
  );
  const setAvatar = useCallback((avatar: number) => setProfile(p => ({ ...p, avatar })), [setProfile]);

  const resetProgress = useCallback(() => {
    void clearProfile();
    setProfile(() => createDefaultProfile());
    log("Your progress has been reset. A new journey begins.", "info");
  }, [log, setProfile]);

  return {
    profile,
    dungeon,
    hunt,
    run,
    next: nextPiece(dungeon, run, sensed),
    status,
    fallen,
    recharge,
    log,
    messages,
    popups,
    focus,
    summary,
    closeSummary: () => setSummary(null),
    shardView,
    openShards: () => setShardView({ justFound: null }),
    closeShards: () => setShardView(null),
    levelUp,
    startHunt,
    cycleAvatar,
    setAvatar,
    resetProgress,
  };
}

export type GameSession = ReturnType<typeof useGameSession>;
