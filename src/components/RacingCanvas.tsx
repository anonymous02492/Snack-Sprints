import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Flame,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { drawFoodRacer, drawTrackEntity } from '../canvas/racerRenderer';
import { drawTrackEnvironment, getTrackGeometry } from '../canvas/trackRenderer';
import { formatRaceTime, getRacerById, RACERS } from '../data/gameData';
import {
  EntityType,
  FloatingCallout,
  Particle,
  RacerConfig,
  RacerId,
  RacerStanding,
  RaceResult,
  TrackConfig,
  TrackEntity,
  UpgradeLevels,
} from '../types/game';

interface RacingCanvasProps {
  track: TrackConfig;
  playerRacerId: RacerId;
  upgrades: UpgradeLevels;
  soundMuted: boolean;
  onToggleSound: () => void;
  onRaceFinish: (result: RaceResult) => void;
  onExitRace: () => void;
}

interface ActiveRacer {
  config: RacerConfig;
  isPlayer: boolean;
  worldX: number;
  y: number;
  vy: number;
  speed: number;
  wheelAngle: number;
  boostTimer: number;
  turboCharge: number; // 0 to 100
  wobbleTimer: number;
  finished: boolean;
  finishTimeMs: number;
  aiPreferredLaneOffset: number;
  aiDecisionTimer: number;
  aiSpeedJitter: number;
}

interface HudSnapshot {
  elapsedMs: number;
  position: number;
  turboCharge: number;
  isBoosting: boolean;
  coinsCollected: number;
  countdownStep: number; // 3, 2, 1, 0 (GO!), -1 (racing)
  finishedBanner: boolean;
  progressList: {
    id: RacerId;
    name: string;
    isPlayer: boolean;
    progress: number;
    color: string;
  }[];
}

function buildTrackEntities(track: TrackConfig, trackLengthPx: number): TrackEntity[] {
  const entities: TrackEntity[] = [];
  let idCounter = 1;

  // Deterministic-feeling rich placement from x = 380 up to trackLengthPx - 280
  const startX = 380;
  const endX = trackLengthPx - 260;

  let cursor = startX;
  while (cursor < endX) {
    const lane = Math.floor(Math.random() * 4);
    const roll = Math.random();

    if (roll < 0.36) {
      // Line of 3 coins
      for (let i = 0; i < 3; i++) {
        entities.push({
          id: idCounter++,
          type: 'coin',
          x: cursor + i * 52,
          lane,
          yOffset: 0,
          collectedOrHit: false,
          bobPhase: Math.random() * Math.PI * 2,
        });
      }
      cursor += 230;
    } else if (roll < 0.54) {
      // Speed boost pad + maybe an obstacle in another lane
      entities.push({
        id: idCounter++,
        type: 'boost_pad',
        x: cursor,
        lane,
        yOffset: 0,
        collectedOrHit: false,
        bobPhase: 0,
      });

      const otherLane = (lane + 1 + Math.floor(Math.random() * 2)) % 4;
      const obsType: EntityType =
        track.id === 'diner'
          ? Math.random() < 0.6
            ? 'ketchup_spill'
            : 'rolling_fork'
          : track.id === 'picnic'
          ? Math.random() < 0.55
            ? 'ice_cube'
            : 'ketchup_spill'
          : Math.random() < 0.45
          ? 'rolling_fork'
          : Math.random() < 0.5
          ? 'ice_cube'
          : 'ketchup_spill';

      entities.push({
        id: idCounter++,
        type: obsType,
        x: cursor + 55,
        lane: otherLane,
        yOffset: 0,
        collectedOrHit: false,
        bobPhase: 0,
      });
      cursor += 250;
    } else if (roll < 0.68) {
      // Fizz Turbo Can
      entities.push({
        id: idCounter++,
        type: 'fizz_can',
        x: cursor,
        lane,
        yOffset: 0,
        collectedOrHit: false,
        bobPhase: Math.random() * Math.PI * 2,
      });
      cursor += 210;
    } else {
      // Obstacle cluster (1 or 2 obstacles leaving at least 2 lanes clear)
      const hazardPool: EntityType[] =
        track.id === 'diner'
          ? ['ketchup_spill', 'rolling_fork']
          : track.id === 'picnic'
          ? ['ice_cube', 'ketchup_spill']
          : ['rolling_fork', 'ice_cube', 'ketchup_spill'];

      const h1 = hazardPool[Math.floor(Math.random() * hazardPool.length)];
      entities.push({
        id: idCounter++,
        type: h1,
        x: cursor,
        lane,
        yOffset: 0,
        collectedOrHit: false,
        bobPhase: 0,
      });

      if (track.id !== 'diner' || Math.random() < 0.45) {
        const secondLane = (lane + 2) % 4;
        const h2 = hazardPool[Math.floor(Math.random() * hazardPool.length)];
        entities.push({
          id: idCounter++,
          type: h2,
          x: cursor + 40,
          lane: secondLane,
          yOffset: 0,
          collectedOrHit: false,
          bobPhase: 0,
        });
      }

      // Put a rewarding coin in a safe lane nearby
      const safeLane = (lane + 1) % 4;
      entities.push({
        id: idCounter++,
        type: 'coin',
        x: cursor + 20,
        lane: safeLane,
        yOffset: 0,
        collectedOrHit: false,
        bobPhase: 0,
      });

      cursor += track.id === 'midnight' ? 195 : track.id === 'picnic' ? 215 : 240;
    }
  }

  return entities;
}

export function RacingCanvas({
  track,
  playerRacerId,
  upgrades,
  soundMuted,
  onToggleSound,
  onRaceFinish,
  onExitRace,
}: RacingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  const trackLengthPx = useMemo(() => track.lengthMeters * 4.2, [track.lengthMeters]);

  const inputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    boostPressed: false,
  });

  const [hud, setHud] = useState<HudSnapshot>({
    elapsedMs: 0,
    position: 1,
    turboCharge: 55,
    isBoosting: false,
    coinsCollected: 0,
    countdownStep: 3,
    finishedBanner: false,
    progressList: [],
  });

  const [raceKey, setRaceKey] = useState(0);

  const restartCurrentRace = useCallback(() => {
    setPaused(false);
    pausedRef.current = false;
    setRaceKey((k) => k + 1);
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (next) {
        soundEngine.stopMusic();
      } else {
        soundEngine.startMusic();
      }
      return next;
    });
  }, []);

  const triggerManualBoost = useCallback(() => {
    inputRef.current.boostPressed = true;
  }, []);

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') inputRef.current.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') inputRef.current.down = true;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputRef.current.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') inputRef.current.right = true;
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        inputRef.current.boostPressed = true;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') inputRef.current.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') inputRef.current.down = false;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') inputRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause]);

  // Main 60FPS Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const canvasW = 1040;
    const canvasH = 480;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;

    const geo = getTrackGeometry(canvasW, canvasH);

    // Choose 3 AI rivals
    const rivals = RACERS.filter((r) => r.id !== playerRacerId).slice(0, 3);
    const playerCfg = getRacerById(playerRacerId);
    const lineupConfigs = [playerCfg, ...rivals];

    // Starting grid positions (all aligned at x = 0, spaced across the 4 lanes)
    const racers: ActiveRacer[] = lineupConfigs.map((cfg, idx) => ({
      config: cfg,
      isPlayer: idx === 0,
      worldX: 0,
      y: geo.laneCenters[idx],
      vy: 0,
      speed: 0,
      wheelAngle: 0,
      boostTimer: 0,
      turboCharge: idx === 0 ? 60 : 40,
      wobbleTimer: 0,
      finished: false,
      finishTimeMs: 0,
      aiPreferredLaneOffset: (Math.random() - 0.5) * 14,
      aiDecisionTimer: 0.2 + Math.random() * 0.4,
      aiSpeedJitter: 0.96 + Math.random() * 0.08,
    }));

    const entities = buildTrackEntities(track, trackLengthPx);
    const particles: Particle[] = [];
    const callouts: FloatingCallout[] = [];
    let calloutId = 1;

    let countdownTimer = 2.6; // 3..2..1..GO!
    let lastCountdownPlayed = 4;
    let raceStarted = false;
    let elapsedMs = 0;
    let coinsCollected = 0;
    let postFinishTimer = -1;
    let resultEmitted = false;
    let goBannerTimer = 0;

    let lastTs = performance.now();
    let rafId = 0;
    let hudTick = 0;

    const spawnParticles = (
      x: number,
      y: number,
      count: number,
      colors: string[],
      shape: Particle['shape'] = 'circle',
      speedScale: number = 1
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = (45 + Math.random() * 140) * speedScale;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag - 25,
          life: 0.55 + Math.random() * 0.5,
          maxLife: 1.05,
          size: 3.5 + Math.random() * 4.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
        });
      }
    };

    const addCallout = (x: number, y: number, text: string, color: string) => {
      callouts.push({
        id: calloutId++,
        x,
        y,
        text,
        color,
        life: 0.9,
        maxLife: 0.9,
      });
    };

    const emitResults = () => {
      if (resultEmitted) return;
      resultEmitted = true;

      // Compute final time estimates for any AI that hasn't quite crossed the line
      const sorted = [...racers].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.worldX - a.worldX;
      });

      const standings: RacerStanding[] = sorted.map((r, index) => {
        const estTime = r.finished
          ? r.finishTimeMs
          : elapsedMs + ((trackLengthPx - r.worldX) / Math.max(260, r.speed)) * 1000;
        return {
          racerId: r.config.id,
          name: r.config.name,
          isPlayer: r.isPlayer,
          position: index + 1,
          finishTimeMs: Math.round(estTime),
          progress: Math.min(1, r.worldX / trackLengthPx),
          accentColor: r.config.accentColor,
        };
      });

      const playerStanding = standings.find((s) => s.isPlayer)!;
      const prizeMultiplier =
        playerStanding.position === 1
          ? 1
          : playerStanding.position === 2
          ? 0.65
          : playerStanding.position === 3
          ? 0.4
          : 0.25;
      const prizeCoins = Math.round(track.rewardBonus * prizeMultiplier);

      soundEngine.playVictory(playerStanding.position === 1);

      onRaceFinish({
        trackId: track.id,
        playerPosition: playerStanding.position,
        playerTimeMs: playerStanding.finishTimeMs,
        coinsCollected,
        prizeCoins,
        isNewRecord: false, // Computed in App with persisted bestTimes
        standings,
      });
    };

    const step = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);

      if (!pausedRef.current) {
        const player = racers[0];

        // Countdown phase
        if (!raceStarted) {
          countdownTimer -= dt;
          const stepNum = countdownTimer > 1.8 ? 3 : countdownTimer > 1.0 ? 2 : countdownTimer > 0.25 ? 1 : 0;

          if (stepNum !== lastCountdownPlayed) {
            lastCountdownPlayed = stepNum;
            soundEngine.playCountdownBeep(stepNum === 0);
          }

          // Rev smoke at starting line
          if (Math.random() < 0.35) {
            for (const r of racers) {
              particles.push({
                x: r.worldX - 36,
                y: r.y + 4,
                vx: -40 - Math.random() * 40,
                vy: -10 - Math.random() * 25,
                life: 0.35,
                maxLife: 0.35,
                size: 4 + Math.random() * 4,
                color: 'rgba(148, 163, 184, 0.65)',
                shape: 'circle',
              });
            }
          }

          if (countdownTimer <= 0.2) {
            raceStarted = true;
            goBannerTimer = 0.85;
            soundEngine.startMusic();
          }
        } else {
          if (goBannerTimer > 0) goBannerTimer -= dt;
          if (!player.finished) {
            elapsedMs += dt * 1000;
          } else {
            elapsedMs += dt * 1000;
          }

          // Update racers
          for (const r of racers) {
            const engineBonus = r.isPlayer ? upgrades.engine * 24 : 0;
            const turboDurationBonus = r.isPlayer ? upgrades.turbo * 0.28 : 0;
            const handlingBonus = r.isPlayer ? upgrades.handling * 28 : 0;

            const trackDifficultySpeed = track.id === 'midnight' ? 1.09 : track.id === 'picnic' ? 1.04 : 1.0;
            const baseMaxSpeed = (395 + r.config.speedStat * 13 + engineBonus) * trackDifficultySpeed;
            const baseAccel = 260 + r.config.accelStat * 18;
            const steerSpeed = 235 + r.config.handlingStat * 14 + handlingBonus;

            if (r.wobbleTimer > 0) r.wobbleTimer = Math.max(0, r.wobbleTimer - dt);
            if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);

            let targetSpeed = baseMaxSpeed;
            let vyInput = 0;

            if (r.isPlayer && !r.finished) {
              // Player vertical steering
              if (inputRef.current.up) vyInput -= 1;
              if (inputRef.current.down) vyInput += 1;

              // Player throttle control: Smooth auto-cruise + Sprint (Right/D) + Brake (Left/A)
              if (inputRef.current.right) {
                targetSpeed = baseMaxSpeed * 1.12;
              } else if (inputRef.current.left) {
                targetSpeed = baseMaxSpeed * 0.56;
              } else {
                targetSpeed = baseMaxSpeed * 0.98;
              }

              // Trigger manual Turbo Boost if >= 25% charge
              if (inputRef.current.boostPressed) {
                inputRef.current.boostPressed = false;
                if (r.turboCharge >= 25 && r.boostTimer <= 0.1) {
                  const spend = Math.min(r.turboCharge, 50);
                  r.turboCharge -= spend;
                  r.boostTimer = 1.25 + turboDurationBonus + (spend / 50) * 0.35;
                  soundEngine.playBoost();
                  addCallout(r.worldX, r.y - 36, 'TURBO!', '#F97316');
                  spawnParticles(r.worldX - 30, r.y + 4, 14, ['#F97316', '#FACC15', '#EF4444']);
                }
              }

              // Passive trickle charge
              r.turboCharge = Math.min(100, r.turboCharge + dt * 5.5);
            } else if (!r.isPlayer && !r.finished) {
              // AI Racer Logic
              r.aiDecisionTimer -= dt;
              if (r.aiDecisionTimer <= 0) {
                r.aiDecisionTimer = 0.22 + Math.random() * 0.22;
                r.aiSpeedJitter = 0.93 + Math.random() * 0.13;
              }

              // Subtle rubber-banding so AI stays competitive and fun
              const gapToPlayer = player.worldX - r.worldX;
              const rubberFactor = gapToPlayer > 320 ? 1.1 : gapToPlayer < -320 ? 0.92 : 1.0;
              targetSpeed = baseMaxSpeed * r.aiSpeedJitter * rubberFactor;

              // AI obstacle & boost pad lookahead
              let dangerLane = -1;
              let goodLane = -1;
              for (const ent of entities) {
                if (ent.collectedOrHit) continue;
                const dx = ent.x - r.worldX;
                if (dx > 20 && dx < 240) {
                  const laneY = geo.laneCenters[ent.lane];
                  if (Math.abs(laneY - r.y) < geo.laneHeight * 0.55) {
                    if (ent.type === 'ketchup_spill' || ent.type === 'ice_cube' || ent.type === 'rolling_fork') {
                      dangerLane = ent.lane;
                    }
                  }
                  if (ent.type === 'boost_pad' || ent.type === 'fizz_can') {
                    goodLane = ent.lane;
                  }
                }
              }

              if (dangerLane !== -1) {
                const safeOption = dangerLane === 0 ? 1 : dangerLane === 3 ? 2 : dangerLane + (Math.random() < 0.5 ? -1 : 1);
                const destY = geo.laneCenters[safeOption];
                vyInput = destY > r.y ? 1 : -1;
              } else if (goodLane !== -1 && Math.abs(geo.laneCenters[goodLane] - r.y) > 12) {
                vyInput = geo.laneCenters[goodLane] > r.y ? 0.75 : -0.75;
              }
            } else {
              // Post-finish cruise down
              targetSpeed = 160;
            }

            if (r.boostTimer > 0) {
              targetSpeed *= 1.38;
            }
            if (r.wobbleTimer > 0) {
              targetSpeed *= 0.62;
            }

            // Smooth speed integration
            if (r.speed < targetSpeed) {
              r.speed = Math.min(targetSpeed, r.speed + baseAccel * dt * (r.boostTimer > 0 ? 2.2 : 1));
            } else {
              r.speed = Math.max(targetSpeed, r.speed - baseAccel * 1.4 * dt);
            }

            r.worldX += r.speed * dt;
            r.wheelAngle += (r.speed * dt) / 14;

            // Vertical steering
            const targetVy = vyInput * steerSpeed;
            r.vy += (targetVy - r.vy) * Math.min(1, dt * 14);
            r.y += r.vy * dt;

            const minY = geo.roadTop + 26;
            const maxY = geo.roadBottom - 26;
            if (r.y < minY) {
              r.y = minY;
              r.vy = 0;
            } else if (r.y > maxY) {
              r.y = maxY;
              r.vy = 0;
            }

            // Boost exhaust sparks
            if (r.boostTimer > 0 && Math.random() < 0.55) {
              particles.push({
                x: r.worldX - 38,
                y: r.y + 4 + (Math.random() - 0.5) * 8,
                vx: -90 - Math.random() * 80,
                vy: (Math.random() - 0.5) * 40,
                life: 0.25,
                maxLife: 0.25,
                size: 4 + Math.random() * 3,
                color: Math.random() < 0.5 ? '#F97316' : '#FDE047',
                shape: 'circle',
              });
            }

            // Check collisions with entities
            if (!r.finished) {
              for (const ent of entities) {
                if (ent.collectedOrHit && ent.type !== 'boost_pad') continue;
                const entY = geo.laneCenters[ent.lane] + ent.yOffset;
                const dx = Math.abs(ent.x - r.worldX);
                const dy = Math.abs(entY - r.y);

                if (dx < 34 && dy < 24) {
                  if (ent.type === 'coin') {
                    ent.collectedOrHit = true;
                    if (r.isPlayer) {
                      coinsCollected += 1;
                      r.turboCharge = Math.min(100, r.turboCharge + 6);
                      soundEngine.playCoin();
                      addCallout(ent.x, entY - 22, '+1 COIN', '#CA8A04');
                    }
                    spawnParticles(ent.x, entY, 8, ['#FACC15', '#FEF08A', '#F59E0B'], 'star', 0.8);
                  } else if (ent.type === 'boost_pad') {
                    if (r.boostTimer < 0.9) {
                      r.boostTimer = 1.15 + (r.isPlayer ? upgrades.turbo * 0.2 : 0);
                      if (r.isPlayer) {
                        soundEngine.playBoost();
                        addCallout(ent.x, entY - 26, 'SPEED BOOST!', '#EA580C');
                      }
                      spawnParticles(ent.x, entY, 10, ['#F97316', '#FDE047']);
                    }
                  } else if (ent.type === 'fizz_can') {
                    ent.collectedOrHit = true;
                    r.turboCharge = Math.min(100, r.turboCharge + 38);
                    if (r.isPlayer) {
                      soundEngine.playFizz();
                      addCallout(ent.x, entY - 24, '+TURBO!', '#0891B2');
                    }
                    spawnParticles(ent.x, entY, 10, ['#06B6D4', '#BAE6FD', '#FDE047']);
                  } else {
                    // Obstacle hit!
                    ent.collectedOrHit = true;
                    r.wobbleTimer = Math.max(0.35, 0.72 - (r.isPlayer ? upgrades.handling * 0.08 : 0));
                    r.speed *= 0.56;
                    if (r.isPlayer) {
                      soundEngine.playBump();
                      const label =
                        ent.type === 'ketchup_spill'
                          ? 'SPLAT!'
                          : ent.type === 'ice_cube'
                          ? 'SLIP!'
                          : 'BUMP!';
                      addCallout(ent.x, entY - 24, label, '#DC2626');
                    }
                    const splashColors =
                      ent.type === 'ketchup_spill'
                        ? ['#DC2626', '#EF4444']
                        : ent.type === 'ice_cube'
                        ? ['#BAE6FD', '#38BDF8', '#FFFFFF']
                        : ['#94A3B8', '#CBD5E1'];
                    spawnParticles(ent.x, entY, 12, splashColors);
                  }
                }
              }
            }

            // Finish line check!
            if (!r.finished && r.worldX >= trackLengthPx) {
              r.finished = true;
              r.finishTimeMs = elapsedMs;

              if (r.isPlayer) {
                postFinishTimer = 1.45;
                // Confetti explosion at finish line!
                spawnParticles(
                  r.worldX,
                  r.y - 30,
                  55,
                  ['#EF4444', '#FACC15', '#22C55E', '#3B82F6', '#EC4899'],
                  'rect',
                  1.9
                );
              }
            }
          }

          if (postFinishTimer > 0) {
            postFinishTimer -= dt;
            if (postFinishTimer <= 0) {
              emitResults();
            }
          }
        }

        // Update particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.shape === 'rect') {
            p.vy += 180 * dt; // confetti gravity
          }
          if (p.rotation !== undefined && p.vRot !== undefined) {
            p.rotation += p.vRot * dt;
          }
          p.life -= dt;
          if (p.life <= 0) {
            particles.splice(i, 1);
          }
        }

        // Update floating callouts
        for (let i = callouts.length - 1; i >= 0; i--) {
          const c = callouts[i];
          c.y -= 36 * dt;
          c.life -= dt;
          if (c.life <= 0) {
            callouts.splice(i, 1);
          }
        }
      }

      // RENDER FRAME
      const player = racers[0];
      const cameraX = player.worldX - 240;
      const timeSec = now / 1000;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, canvasW, canvasH);

      // 1. Track & Scenery
      drawTrackEnvironment(ctx, track, geo, cameraX, trackLengthPx);

      // 2. Track Entities in view
      for (const ent of entities) {
        if (ent.collectedOrHit && ent.type !== 'boost_pad') continue;
        const sx = ent.x - cameraX;
        if (sx < -60 || sx > canvasW + 60) continue;
        const sy = geo.laneCenters[ent.lane] + ent.yOffset;
        drawTrackEntity(ctx, ent.type, sx, sy, timeSec);
      }

      // 3. Draw Racers sorted top-to-bottom by Y for natural 2D depth overlap
      const sortedByY = [...racers].sort((a, b) => a.y - b.y);
      for (const r of sortedByY) {
        const sx = r.worldX - cameraX;
        if (sx < -120 || sx > canvasW + 120) continue;
        const tilt = Math.max(-0.18, Math.min(0.18, r.vy * 0.00055));
        drawFoodRacer(ctx, r.config.id, {
          x: sx,
          y: r.y,
          scale: 1,
          wheelAngle: r.wheelAngle,
          isBoosting: r.boostTimer > 0,
          wobbleTimer: r.wobbleTimer,
          tilt,
          isPlayer: r.isPlayer,
          timeSec,
        });

        // Subtle name tag above player or close rival
        ctx.save();
        ctx.font = r.isPlayer ? '700 12px "Plus Jakarta Sans", sans-serif' : '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const tagText = r.isPlayer ? `YOU · ${r.config.name}` : r.config.name;
        const textWidth = ctx.measureText(tagText).width;
        ctx.fillStyle = r.isPlayer ? 'rgba(15, 23, 42, 0.85)' : 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.roundRect(sx - textWidth / 2 - 7, r.y - 44, textWidth + 14, 18, 4);
        ctx.fill();
        ctx.fillStyle = r.isPlayer ? '#FACC15' : '#F8FAFC';
        ctx.fillText(tagText, sx, r.y - 31);
        ctx.restore();
      }

      // 4. Particles
      for (const p of particles) {
        const sx = p.x - cameraX;
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sx, p.y);
        if (p.rotation) ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Floating Callouts
      for (const c of callouts) {
        const sx = c.x - cameraX;
        const alpha = Math.max(0, c.life / c.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 15px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeText(c.text, sx, c.y);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, sx, c.y);
        ctx.restore();
      }

      // 6. Countdown Traffic Light or GO! or FINISH! Overlay on Canvas
      if (!raceStarted) {
        const stepNum = countdownTimer > 1.8 ? 3 : countdownTimer > 1.0 ? 2 : countdownTimer > 0.25 ? 1 : 0;
        drawTrafficCountdown(ctx, canvasW, canvasH, stepNum);
      } else if (goBannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, goBannerTimer * 2);
        ctx.font = '800 54px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText('GO!', canvasW / 2, canvasH * 0.34);
        ctx.fillStyle = '#4ADE80';
        ctx.fillText('GO!', canvasW / 2, canvasH * 0.34);
        ctx.restore();
      }

      if (player.finished) {
        ctx.save();
        ctx.font = '800 52px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText('FINISH!', canvasW / 2, canvasH * 0.34);
        ctx.fillStyle = '#FACC15';
        ctx.fillText('FINISH!', canvasW / 2, canvasH * 0.34);
        ctx.restore();
      }

      ctx.restore();

      // Update React HUD at ~15fps so DOM stays silky fast
      hudTick += dt;
      if (hudTick >= 0.065) {
        hudTick = 0;
        const ranked = [...racers].sort((a, b) => {
          if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.worldX - a.worldX;
        });
        const pos = ranked.findIndex((r) => r.isPlayer) + 1;
        const cStep = !raceStarted
          ? countdownTimer > 1.8
            ? 3
            : countdownTimer > 1.0
            ? 2
            : countdownTimer > 0.25
            ? 1
            : 0
          : -1;

        setHud({
          elapsedMs,
          position: pos,
          turboCharge: Math.round(player.turboCharge),
          isBoosting: player.boostTimer > 0,
          coinsCollected,
          countdownStep: cStep,
          finishedBanner: player.finished,
          progressList: racers.map((r) => ({
            id: r.config.id,
            name: r.config.name,
            isPlayer: r.isPlayer,
            progress: Math.max(0, Math.min(1, r.worldX / trackLengthPx)),
            color: r.config.accentColor,
          })),
        });
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      soundEngine.stopMusic();
    };
  }, [playerRacerId, track, trackLengthPx, upgrades, raceKey, onRaceFinish]);

  const posSuffix = hud.position === 1 ? 'st' : hud.position === 2 ? 'nd' : hud.position === 3 ? 'rd' : 'th';
  const turboReady = hud.turboCharge >= 25;

  return (
    <div ref={containerRef} className="w-full max-w-[1160px] mx-auto flex flex-col gap-3">
      {/* Compact Race HUD */}
      <div className="bg-white border border-stone-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-xs text-stone-500 font-medium">Position</div>
            <div className="text-2xl font-display font-extrabold text-stone-900 tabular-nums leading-tight">
              {hud.position}
              <span className="text-sm font-semibold text-stone-500">{posSuffix} / 4</span>
            </div>
          </div>

          <div className="h-8 w-px bg-stone-200" aria-hidden="true" />

          <div>
            <div className="text-xs text-stone-500 font-medium">Race Time</div>
            <div className="text-xl font-mono font-bold text-stone-900 tabular-nums leading-tight">
              {formatRaceTime(hud.elapsedMs)}
            </div>
          </div>

          <div className="h-8 w-px bg-stone-200 hidden sm:block" aria-hidden="true" />

          <div className="hidden sm:block">
            <div className="text-xs text-stone-500 font-medium">Coins</div>
            <div className="text-xl font-mono font-bold text-amber-600 tabular-nums leading-tight flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-500" />
              {hud.coinsCollected}
            </div>
          </div>
        </div>

        {/* Live Progress Track Bar (Start -> Finish) */}
        <div className="flex-1 min-w-[210px] max-w-md hidden md:flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-stone-500 font-medium">
            <span>Start</span>
            <span>{track.name}</span>
            <span className="inline-flex items-center gap-1 text-stone-700 font-semibold">
              <Flag className="w-3 h-3 text-red-600" /> Finish
            </span>
          </div>
          <div className="relative h-3 bg-stone-100 border border-stone-200 rounded-full overflow-visible">
            {hud.progressList.map((r) => (
              <div
                key={r.id}
                title={r.name}
                style={{
                  left: `calc(${Math.round(r.progress * 100)}% - 7px)`,
                  backgroundColor: r.color,
                }}
                className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-transform duration-75 ${
                  r.isPlayer
                    ? 'w-4 h-4 ring-2 ring-amber-400 z-20 shadow-sm'
                    : 'w-3 h-3 opacity-80 z-10'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Turbo Meter + Utility Controls */}
        <div className="flex items-center gap-3">
          <div className="w-32">
            <div className="flex items-center justify-between text-xs font-medium mb-1">
              <span className="text-stone-600">Turbo</span>
              <span className={`tabular-nums font-bold ${turboReady ? 'text-orange-600' : 'text-stone-400'}`}>
                {hud.isBoosting ? 'ACTIVE' : turboReady ? 'READY' : `${hud.turboCharge}%`}
              </span>
            </div>
            <div className="h-2.5 bg-stone-100 border border-stone-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.isBoosting ? 'bg-amber-400' : turboReady ? 'bg-orange-500' : 'bg-stone-300'
                }`}
                style={{ width: `${hud.turboCharge}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
            className="p-2.5 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Resume race' : 'Pause race'}
            className="p-2.5 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={restartCurrentRace}
            aria-label="Restart race"
            className="p-2.5 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main 2D Race Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-stone-300 bg-stone-900 shadow-md">
        <canvas
          ref={canvasRef}
          className="w-full aspect-[1040/480] block select-none"
        />

        {/* Pause Overlay */}
        {paused && (
          <div className="absolute inset-0 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-6 z-30">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-sm text-center shadow-xl">
              <h2 className="text-2xl font-display font-bold text-stone-900">Race Paused</h2>
              <p className="text-sm text-stone-600 mt-1 mb-6">
                Take a breather or jump right back onto {track.name}.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={togglePause}
                  className="w-full py-2.5 px-4 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Resume Race
                </button>
                <button
                  type="button"
                  onClick={restartCurrentRace}
                  className="w-full py-2.5 px-4 rounded-lg border border-stone-200 bg-stone-50 text-stone-800 font-semibold hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Restart Track
                </button>
                <button
                  type="button"
                  onClick={onExitRace}
                  className="w-full py-2.5 px-4 rounded-lg text-stone-600 font-medium hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Back to Garage
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tactile Touch / Mouse & Keyboard Control Strip */}
      <div className="bg-white border border-stone-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.up = true;
            }}
            onPointerUp={() => {
              inputRef.current.up = false;
            }}
            onPointerLeave={() => {
              inputRef.current.up = false;
            }}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-200 bg-stone-50 active:bg-stone-200 text-stone-800 font-semibold text-sm flex items-center gap-1.5 select-none cursor-pointer whitespace-nowrap"
          >
            <ArrowUp className="w-4 h-4" /> Steer Up
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.down = true;
            }}
            onPointerUp={() => {
              inputRef.current.down = false;
            }}
            onPointerLeave={() => {
              inputRef.current.down = false;
            }}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-200 bg-stone-50 active:bg-stone-200 text-stone-800 font-semibold text-sm flex items-center gap-1.5 select-none cursor-pointer whitespace-nowrap"
          >
            <ArrowDown className="w-4 h-4" /> Steer Down
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-3 text-xs text-stone-500">
          <span>W / S or Arrows to Steer</span>
          <span aria-hidden="true">·</span>
          <span>D / Right to Sprint</span>
          <span aria-hidden="true">·</span>
          <span>A / Left to Brake</span>
          <span aria-hidden="true">·</span>
          <span>Space for Turbo</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.left = true;
            }}
            onPointerUp={() => {
              inputRef.current.left = false;
            }}
            onPointerLeave={() => {
              inputRef.current.left = false;
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 active:bg-stone-200 text-stone-700 font-semibold text-sm flex items-center gap-1 select-none cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" /> Brake
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.right = true;
            }}
            onPointerUp={() => {
              inputRef.current.right = false;
            }}
            onPointerLeave={() => {
              inputRef.current.right = false;
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 active:bg-stone-200 text-stone-800 font-semibold text-sm flex items-center gap-1 select-none cursor-pointer whitespace-nowrap"
          >
            Sprint <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={triggerManualBoost}
            disabled={!turboReady}
            className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 select-none transition-colors whitespace-nowrap ${
              turboReady
                ? 'bg-orange-600 text-white hover:bg-orange-500 active:bg-orange-700 cursor-pointer shadow-xs'
                : 'bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed'
            }`}
          >
            <Flame className="w-4 h-4" /> Turbo Boost
          </button>
        </div>
      </div>
    </div>
  );
}

function drawTrafficCountdown(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stepNum: number
) {
  ctx.save();
  const cx = width / 2;
  const cy = height * 0.25;

  // Traffic light housing
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - 72, cy - 28, 144, 56, 14);
  ctx.fill();
  ctx.stroke();

  const lights = [
    { x: cx - 42, active: stepNum <= 3 && stepNum > 0, color: '#EF4444' },
    { x: cx, active: stepNum <= 2 && stepNum > 0, color: '#FACC15' },
    { x: cx + 42, active: stepNum === 0, color: '#22C55E' },
  ];

  for (const l of lights) {
    ctx.beginPath();
    ctx.arc(l.x, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = l.active ? l.color : '#334155';
    ctx.fill();
  }

  // Big Countdown Text
  const label = stepNum > 0 ? String(stepNum) : 'GO!';
  ctx.font = '800 46px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0F172A';
  ctx.strokeText(label, cx, cy + 72);
  ctx.fillStyle = stepNum === 0 ? '#4ADE80' : '#FFFFFF';
  ctx.fillText(label, cx, cy + 72);

  ctx.restore();
}
