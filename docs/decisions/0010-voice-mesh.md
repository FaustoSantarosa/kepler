# 0010 — Voice: an audio-only WebRTC mesh, effects applied by the listener

**Date:** 2026-12-20 · **Status:** accepted

## Context
The crew talks through each astronaut's comm device: a group call with no range, where damage distorts, a broken
side goes silent, a helmet taken off leaves only nearby voices, and interference jitters the sound. Game data
already flows host <-> guest over WebRTC data channels; guests are not linked to each other.

## Decision
- Every pair of online crew members gets its own **audio-only** `RTCPeerConnection` (4 players = 6 links), separate
  from the data links. The member with the smaller id offers. Signals carry `voice: true` inside the forwarded
  `data`, so the server (which never reads `data`) needed no change.
- Each link has one send-and-receive audio transceiver; the microphone is put in with `replaceTrack`, so a late or
  missing microphone needs no new handshake (no mic = you still hear everyone).
- The **listener's browser** shapes every incoming voice with Web Audio (WaveShaper + lowpass + square jitter gain
  + volume), with numbers computed from its own copy of the game state: speaker's emit health, own receive health,
  helmets on/off, distance between astronauts, interference (planet core + storms, `gameStory_interference`; none in open space). Nothing about voice is in the game state or the snapshot.
- Plumbing in `client/net` (`voiceLink`, `voiceMic`, `voiceEffects`), rules in `client/app/appVoiceMix`, glue in `appVoice`.

## Consequences
- The data link logic (`peerLink`, `appPeers`) is untouched; voice failing never breaks the game.
- A sender cannot hide its state: effects follow the shared game state, so all listeners agree.
- Audio uses its own connections, so one more ICE handshake per pair (cheap; same STUN; strict networks may need TURN, as for data).
- Waiting room: plain voice, no effects. Solo: no voice at all.
